import assert from "node:assert/strict";
import { describe, it } from "node:test";
import bcryptjs from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import createAuthRouter from "../routes/auth.routes.js";
import createContactSubmissionRouter from "../routes/contact-submission.routes.js";

const JWT_SECRET = "test-only-auth-contact-secret";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;

const listen = async router => {
    const app = express();
    app.use(express.json());
    app.use(router);

    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
    });

    return {
        baseUrl: `http://127.0.0.1:${server.address().port}`,
        async close() {
            await new Promise((resolve, reject) => {
                server.close(error => error ? reject(error) : resolve());
            });
        }
    };
};

const withServer = async (router, callback) => {
    const server = await listen(router);
    try {
        await callback(server.baseUrl);
    } finally {
        await server.close();
    }
};

const postJson = (baseUrl, path, body) => fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
});

const tokenFromResponse = response => {
    const cookie = response.headers.get("set-cookie");
    assert.ok(cookie, "authentication cookie should be set");
    const tokenPair = cookie.split(";")[0];
    assert.match(tokenPair, /^token=/);
    return tokenPair.slice("token=".length);
};

const cookieAttributes = response => new Set(
    response.headers.get("set-cookie")
        .split(";")
        .slice(1)
        .map(attribute => attribute.trim().toLowerCase())
);

const assertSevenDayToken = token => {
    const payload = jwt.verify(token, JWT_SECRET);
    assert.equal(typeof payload.id, "string");
    assert.match(payload.jti, UUID_PATTERN);
    assert.equal(payload.exp - payload.iat, SEVEN_DAYS_SECONDS);
    return payload;
};

const makeAuthRouter = (UserModel, limitCalls = { signup: 0, login: 0 }) => {
    const signupLimiter = (_req, _res, next) => {
        limitCalls.signup += 1;
        next();
    };
    const loginLimiter = (_req, _res, next) => {
        limitCalls.login += 1;
        next();
    };

    return {
        router: createAuthRouter({
            UserModel,
            signupLimiter,
            loginLimiter,
            jwtSecret: () => JWT_SECRET,
            nodeEnv: () => "production"
        }),
        signupLimiter,
        loginLimiter,
        limitCalls
    };
};

describe("extracted auth and contact successful paths", { concurrency: false }, () => {
    it("declares POST signup/login routes with their corresponding rate limiters", () => {
        const signupLimiter = (_req, _res, next) => next();
        const loginLimiter = (_req, _res, next) => next();
        const router = createAuthRouter({
            UserModel: {},
            signupLimiter,
            loginLimiter,
            jwtSecret: () => JWT_SECRET,
            nodeEnv: () => "test"
        });
        const routes = new Map(
            router.stack
                .filter(layer => layer.route)
                .map(layer => [layer.route.path, layer.route])
        );

        for (const [path, limiter] of [
            ["/api/signup", signupLimiter],
            ["/api/login", loginLimiter]
        ]) {
            const route = routes.get(path);
            assert.ok(route, `${path} should be registered`);
            assert.equal(route.methods.post, true);
            assert.equal(route.stack[0].handle, limiter);
        }
    });

    it("successfully signs up with a hashed password, seven-day JWT, safe response, and secure cookie", async t => {
        const events = [];
        const savedUsers = [];
        const plaintextPassword = "test-password-123";
        const actualHash = bcryptjs.hash.bind(bcryptjs);
        const hashSpy = t.mock.method(bcryptjs, "hash", async (...args) => {
            events.push("password-hash");
            return actualHash(...args);
        });
        const UserModel = {
            async findOne() {
                return null;
            },
            async create(userData) {
                events.push("user-create");
                savedUsers.push(userData);
                return {
                    ...userData,
                    _id: "signup-user-id",
                    role: "user",
                    profiles: [{ _id: "profile-id", name: "Main", image: "poster.jpg", watchlist: [] }]
                };
            }
        };
        const auth = makeAuthRouter(UserModel);
        let signupToken;
        let signupCookieAttributes;

        await withServer(auth.router, async baseUrl => {
            const response = await postJson(baseUrl, "/api/signup", {
                username: "  MovieFan  ",
                email: "  MOVIE@example.com ",
                password: plaintextPassword
            });

            assert.equal(response.status, 201);
            signupToken = tokenFromResponse(response);
            signupCookieAttributes = cookieAttributes(response);
            assert.deepEqual(await response.json(), {
                userDoc: {
                    _id: "signup-user-id",
                    username: "MovieFan",
                    email: "movie@example.com",
                    role: "user",
                    profiles: [{ _id: "profile-id", name: "Main", image: "poster.jpg" }]
                },
                message: "User registered successfully"
            });
            assert.equal(auth.limitCalls.signup, 1);
            assert.equal(auth.limitCalls.login, 0);
        });

        assert.deepEqual(events, ["password-hash", "user-create"]);
        assert.equal(hashSpy.mock.callCount(), 1);
        assert.equal(savedUsers.length, 1);
        assert.notEqual(savedUsers[0].password, plaintextPassword);
        assert.match(savedUsers[0].password, /^\$2[aby]\$\d\d\$/);
        assert.equal(await bcryptjs.compare(plaintextPassword, savedUsers[0].password), true);

        const payload = assertSevenDayToken(signupToken);
        assert.equal(payload.id, "signup-user-id");
        assert.ok(signupCookieAttributes.has("httponly"));
        assert.ok(signupCookieAttributes.has("secure"));
        assert.ok(signupCookieAttributes.has("samesite=lax"));
        assert.ok(signupCookieAttributes.has("path=/"));
        assert.equal(
            [...signupCookieAttributes].some(attribute => attribute.startsWith("max-age=")),
            false
        );
    });

    it("successfully logs in using bcrypt comparison and issues fresh JWT cookies", async t => {
        const plaintextPassword = "existing-test-password";
        const passwordHash = await bcryptjs.hash(plaintextPassword, 10);
        const userDoc = {
            _id: "login-user-id",
            username: "Reader",
            email: "reader@example.com",
            password: passwordHash,
            role: "user",
            profiles: [{ _id: "profile-id", name: "Reader profile", image: "reader.jpg", watchlist: [] }]
        };
        const lookups = [];
        const UserModel = {
            async findOne(filter) {
                lookups.push(filter);
                return userDoc;
            }
        };
        const actualCompare = bcryptjs.compare.bind(bcryptjs);
        const compareSpy = t.mock.method(bcryptjs, "compare", async (...args) =>
            actualCompare(...args)
        );
        const auth = makeAuthRouter(UserModel);
        const tokens = [];

        await withServer(auth.router, async baseUrl => {
            for (let attempt = 0; attempt < 2; attempt += 1) {
                const response = await postJson(baseUrl, "/api/login", {
                    email: " READER@example.com ",
                    password: plaintextPassword
                });

                assert.equal(response.status, 200);
                assert.deepEqual(await response.json(), {
                    userDoc: {
                        _id: "login-user-id",
                        username: "Reader",
                        email: "reader@example.com",
                        role: "user",
                        profiles: [{
                            _id: "profile-id",
                            name: "Reader profile",
                            image: "reader.jpg"
                        }]
                    },
                    message: "Login successfully"
                });

                const token = tokenFromResponse(response);
                const attributes = cookieAttributes(response);
                assert.ok(attributes.has("httponly"));
                assert.ok(attributes.has("secure"));
                assert.ok(attributes.has("samesite=lax"));
                assert.ok(attributes.has("path=/"));
                assert.ok(attributes.has(`max-age=${SEVEN_DAYS_SECONDS}`));
                tokens.push(token);
            }
        });

        assert.equal(auth.limitCalls.login, 2);
        assert.equal(auth.limitCalls.signup, 0);
        assert.deepEqual(lookups, Array(2).fill({
            $or: [
                { email: "reader@example.com" },
                { username: "READER@example.com" }
            ]
        }));
        assert.equal(compareSpy.mock.callCount(), 2);
        assert.deepEqual(compareSpy.mock.calls.map(call => call.arguments), [
            [plaintextPassword, passwordHash],
            [plaintextPassword, passwordHash]
        ]);
        const firstPayload = assertSevenDayToken(tokens[0]);
        const secondPayload = assertSevenDayToken(tokens[1]);
        assert.equal(firstPayload.id, "login-user-id");
        assert.equal(secondPayload.id, "login-user-id");
        assert.notEqual(firstPayload.jti, secondPayload.jti);
    });

    it("persists validated contact data and sends one escaped admin email with normalized replyTo", async t => {
        const previousEmailUser = process.env.EMAIL_USER;
        const previousEmailPass = process.env.EMAIL_PASS;
        const testEmailUser = "stream-sphere-test@example.invalid";
        const testEmailPass = "test-only-mail-password";
        process.env.EMAIL_USER = testEmailUser;
        process.env.EMAIL_PASS = testEmailPass;
        t.after(() => {
            if (previousEmailUser === undefined) {
                delete process.env.EMAIL_USER;
            } else {
                process.env.EMAIL_USER = previousEmailUser;
            }
            if (previousEmailPass === undefined) {
                delete process.env.EMAIL_PASS;
            } else {
                process.env.EMAIL_PASS = previousEmailPass;
            }
        });

        const events = [];
        const persisted = [];
        const sentMessages = [];
        const transportConfigs = [];
        class FakeContactModel {
            constructor(data) {
                this.data = data;
                persisted.push(data);
            }

            async save() {
                events.push("contact-save");
            }
        }
        const createTransportSpy = t.mock.method(
            nodemailer,
            "createTransport",
            config => {
                transportConfigs.push(config);
                return {
                    async sendMail(mail) {
                        events.push("send-mail");
                        sentMessages.push(mail);
                    }
                };
            }
        );
        const router = createContactSubmissionRouter({
            ContactModel: FakeContactModel,
            contactLimiter: (_req, _res, next) => next()
        });

        await withServer(router, async baseUrl => {
            const response = await postJson(baseUrl, "/api/contact", {
                name: "  <script>Alex</script>  ",
                email: "  Customer@Example.com ",
                subject: "  Hello <world>\r\nBcc: other@example.com  ",
                message: "  First <script>alert('x')</script>\n& second  "
            });

            assert.equal(response.status, 200);
            assert.deepEqual(await response.json(), {
                message: "Message sent successfully! We'll get back to you soon."
            });
        });

        assert.deepEqual(persisted, [{
            name: "<script>Alex</script>",
            email: "customer@example.com",
            subject: "Hello <world>\r\nBcc: other@example.com",
            message: "First <script>alert('x')</script>\n& second"
        }]);
        assert.deepEqual(events, ["contact-save", "send-mail"]);
        assert.equal(createTransportSpy.mock.callCount(), 1);
        assert.deepEqual(transportConfigs, [{
            service: "gmail",
            auth: { user: testEmailUser, pass: testEmailPass }
        }]);
        assert.equal(sentMessages.length, 1);
        assert.equal(sentMessages[0].to, "ananthananth1808@gmail.com");
        assert.equal(sentMessages[0].replyTo, "customer@example.com");
        assert.equal(sentMessages[0].subject.includes("\r"), false);
        assert.equal(sentMessages[0].subject.includes("\n"), false);
        assert.match(sentMessages[0].html, /&lt;script&gt;Alex&lt;\/script&gt;/);
        assert.match(sentMessages[0].html, /&lt;world&gt;/);
        assert.match(sentMessages[0].html, /alert\(&#39;x&#39;\)/);
        assert.match(sentMessages[0].html, /<br>&amp; second/);
        assert.equal(sentMessages.some(mail => mail.to === "customer@example.com"), false);
    });

    it("preserves invalid-email rejection without persisting or sending mail", async t => {
        const persisted = [];
        const createTransportSpy = t.mock.method(nodemailer, "createTransport", () => {
            throw new Error("email transport must not be created for invalid input");
        });
        class FakeContactModel {
            constructor(data) {
                persisted.push(data);
            }

            async save() {}
        }
        const router = createContactSubmissionRouter({
            ContactModel: FakeContactModel,
            contactLimiter: (_req, _res, next) => next()
        });

        await withServer(router, async baseUrl => {
            const response = await postJson(baseUrl, "/api/contact", {
                name: "Test Sender",
                email: "not-an-email",
                subject: "Test",
                message: "Test message"
            });

            assert.equal(response.status, 400);
            assert.deepEqual(await response.json(), {
                message: "Please enter a valid email address"
            });
        });

        assert.deepEqual(persisted, []);
        assert.equal(createTransportSpy.mock.callCount(), 0);
    });
});
