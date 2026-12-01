import assert from "node:assert/strict";
import { describe, it } from "node:test";
import express from "express";
import createWatchlistRouter from "../routes/watchlist.routes.js";
import { WATCHLIST_MAX_ITEMS } from "../models/watchlist.constants.js";

const userId = "test-user";
const profileOneId = "profile-one";
const profileTwoId = "profile-two";

const copy = value => JSON.parse(JSON.stringify(value));

const makeMovies = count =>
    Array.from({ length: count }, (_value, index) => ({
        id: index + 1,
        title: `Movie ${index + 1}`
    }));

const makeSeed = (target, watchlist, additionalProfiles = []) => {
    const profiles = target === "legacy"
        ? []
        : [
            {
                _id: profileOneId,
                name: "Profile One",
                watchlist: target === "profile-one" ? copy(watchlist) : []
            },
            {
                _id: profileTwoId,
                name: "Profile Two",
                watchlist: target === "profile-two" ? copy(watchlist) : []
            }
        ];

    for (const additionalProfile of copy(additionalProfiles)) {
        const existingIndex = profiles.findIndex(
            profile => String(profile._id) === String(additionalProfile._id)
        );

        if (existingIndex === -1) {
            profiles.push(additionalProfile);
        } else {
            profiles[existingIndex] = additionalProfile;
        }
    }

    return {
        _id: userId,
        watchlist: target === "legacy" ? copy(watchlist) : [],
        profiles
    };
};

const makeNullishSeed = (target, kind) => {
    const seed = makeSeed(target, []);
    const profileId = target === "profile-one" ? profileOneId : profileTwoId;
    const document = target === "legacy"
        ? seed
        : seed.profiles.find(profile => profile._id === profileId);

    if (kind === "missing") {
        delete document.watchlist;
    } else {
        document.watchlist = null;
    }

    return seed;
};

const getList = (state, target) => {
    if (target === "legacy") {
        return state.watchlist;
    }

    const profileId = target === "profile-one" ? profileOneId : profileTwoId;
    return state.profiles.find(profile => profile._id === profileId).watchlist;
};

const targetProfileId = target => {
    if (target === "legacy") {
        return null;
    }

    return target === "profile-one" ? profileOneId : profileTwoId;
};

const containsVariant = (watchlist, variants) =>
    watchlist.some(movie => variants.some(variant => movie.id === variant));

// This fake checks expected filters and approximates atomic updates; it does not
// execute MongoDB query semantics.
const createFakeUserModel = state => ({
    async findOneAndUpdate(filter, update, options) {
        if (String(filter._id) !== String(state._id)) {
            return null;
        }

        assert.equal(options.new, true);
        assert.equal(options.runValidators, true);

        let watchlist;
        let variants;
        let target;

        if (filter.profiles) {
            const profileCondition = filter.profiles.$elemMatch;
            const profile = state.profiles.find(
                item => String(item._id) === String(profileCondition._id)
            );

            if (!profile) {
                return null;
            }

            target = profile;
            watchlist = profile.watchlist;
            variants = profileCondition.watchlist?.$not?.$elemMatch?.id?.$in;
        } else {
            target = state;
            watchlist = state.watchlist;
            variants = filter.watchlist?.$not?.$elemMatch?.id?.$in;
        }

        const condition = filter.profiles
            ? filter.profiles.$elemMatch
            : filter;
        const initializesNullishList =
            condition.watchlist === null &&
            condition["watchlist.0"]?.$exists === false;

        if (initializesNullishList) {
            if (watchlist !== null && watchlist !== undefined) {
                return null;
            }

            const movie = filter.profiles
                ? update.$set["profiles.$.watchlist"][0]
                : update.$set.watchlist[0];
            target.watchlist = [copy(movie)];
            return copy(state);
        }

        if (condition["watchlist.99"]?.$exists !== false) {
            return null;
        }

        if (watchlist === null) {
            throw new TypeError("MongoDB $push cannot target a null field");
        }

        watchlist = watchlist || [];
        if (!Array.isArray(watchlist)) {
            throw new TypeError("MongoDB $push requires an array or missing field");
        }

        assert.ok(Array.isArray(variants), "atomic duplicate guard must be present");

        if (
            watchlist.length >= WATCHLIST_MAX_ITEMS ||
            containsVariant(watchlist, variants)
        ) {
            return null;
        }

        const movie = filter.profiles
            ? update.$push["profiles.$.watchlist"]
            : update.$push.watchlist;
        target.watchlist = watchlist;
        watchlist.push(copy(movie));

        return copy(state);
    },

    findById(id) {
        return {
            select: async () =>
                String(id) === String(state._id)
                    ? copy(state)
                    : null
        };
    }
});

const createHarness = async ({ seed, authenticated = true }) => {
    const state = copy(seed);
    const UserModel = createFakeUserModel(state);
    const app = express();

    app.use(express.json());
    app.use(createWatchlistRouter({
        authenticateUser(req, res, next) {
            if (!authenticated) {
                return res.status(401).json({
                    message: "Authentication required"
                });
            }

            const snapshot = copy(state);
            req.user = {
                ...snapshot,
                markModified() {},
                async save() {
                    state.watchlist = copy(this.watchlist);
                    state.profiles = copy(this.profiles);
                }
            };
            next();
        },
        UserModel
    }));

    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
    });

    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    return {
        state,
        async request(method, path, body, { contentType = "application/json", raw = false } = {}) {
            const options = { method, headers: {} };

            if (body !== undefined) {
                options.headers["content-type"] = contentType;
                options.body = raw ? body : JSON.stringify(body);
            }

            const response = await fetch(`${baseUrl}${path}`, options);
            return {
                status: response.status,
                body: await response.json()
            };
        },
        async close() {
            await new Promise((resolve, reject) => {
                server.close(error => error ? reject(error) : resolve());
            });
        }
    };
};

const withHarness = async (options, callback) => {
    const harness = await createHarness(options);

    try {
        await callback(harness);
    } finally {
        await harness.close();
    }
};

const addRequest = (target, movie, profileId = targetProfileId(target)) => ({
    movie,
    profileId
});

const addPath = "/api/watchlist/add";
const watchlistPath = "/api/watchlist";

describe("watchlist routes", { concurrency: false }, () => {
    for (const target of ["legacy", "profile-one"]) {
        it(`adds at 99 items in the ${target} watchlist`, async () => {
            await withHarness(
                { seed: makeSeed(target, makeMovies(99)) },
                async harness => {
                    const result = await harness.request(
                        "POST",
                        addPath,
                        addRequest(target, { id: 1000, title: "Movie 1000" })
                    );

                    assert.equal(result.status, 200);
                    assert.deepEqual(result.body, { message: "Added to watchlist" });
                    assert.equal(getList(harness.state, target).length, 100);
                }
            );
        });

        it(`rejects a distinct movie at 100 items in the ${target} watchlist`, async () => {
            await withHarness(
                { seed: makeSeed(target, makeMovies(100)) },
                async harness => {
                    const result = await harness.request(
                        "POST",
                        addPath,
                        addRequest(target, { id: 1001, title: "Movie 1001" })
                    );

                    assert.equal(result.status, 409);
                    assert.deepEqual(result.body, { message: "Watchlist limit reached" });
                    assert.equal(getList(harness.state, target).length, 100);
                }
            );
        });

        it(`rejects the 101st movie in the ${target} watchlist`, async () => {
            await withHarness(
                { seed: makeSeed(target, makeMovies(99)) },
                async harness => {
                    const first = await harness.request(
                        "POST",
                        addPath,
                        addRequest(target, { id: 1000, title: "Movie 1000" })
                    );
                    const second = await harness.request(
                        "POST",
                        addPath,
                        addRequest(target, { id: 1001, title: "Movie 1001" })
                    );

                    assert.equal(first.status, 200);
                    assert.equal(second.status, 409);
                    assert.deepEqual(second.body, { message: "Watchlist limit reached" });
                    assert.equal(getList(harness.state, target).length, 100);
                }
            );
        });

        it(`keeps duplicate additions below the limit idempotent in the ${target} watchlist`, async () => {
            const movies = [{ id: 123, title: "Existing" }, ...makeMovies(9)];

            await withHarness(
                { seed: makeSeed(target, movies) },
                async harness => {
                    const result = await harness.request(
                        "POST",
                        addPath,
                        addRequest(target, { id: "123", title: "Duplicate" })
                    );

                    assert.equal(result.status, 200);
                    assert.deepEqual(result.body, {
                        message: "Movie already in watchlist"
                    });
                    assert.equal(getList(harness.state, target).length, 10);
                }
            );
        });

        it(`preserves duplicate success at the limit in the ${target} watchlist`, async () => {
            const movies = [{ id: 123, title: "Existing" }, ...makeMovies(99)];

            await withHarness(
                { seed: makeSeed(target, movies) },
                async harness => {
                    const result = await harness.request(
                        "POST",
                        addPath,
                        addRequest(target, { id: "123", title: "Duplicate" })
                    );

                    assert.equal(result.status, 200);
                    assert.deepEqual(result.body, {
                        message: "Movie already in watchlist"
                    });
                    assert.equal(getList(harness.state, target).length, 100);
                }
            );
        });

        it(`prevents concurrent additions from exceeding 100 in the ${target} watchlist`, async () => {
            await withHarness(
                { seed: makeSeed(target, makeMovies(99)) },
                async harness => {
                    const results = await Promise.all([
                        harness.request(
                            "POST",
                            addPath,
                            addRequest(target, { id: 1000, title: "Movie 1000" })
                        ),
                        harness.request(
                            "POST",
                            addPath,
                            addRequest(target, { id: 1001, title: "Movie 1001" })
                        )
                    ]);

                    assert.deepEqual(
                        results.map(result => result.status).sort(),
                        [200, 409]
                    );
                    assert.equal(getList(harness.state, target).length, 100);
                }
            );
        });
    }

    it("initializes missing and null legacy and profile watchlists", async () => {
        for (const target of ["legacy", "profile-one"]) {
            for (const kind of ["missing", "null"]) {
                await withHarness(
                    { seed: makeNullishSeed(target, kind) },
                    async harness => {
                        const result = await harness.request(
                            "POST",
                            addPath,
                            addRequest(target, { id: 1, title: "Movie 1" })
                        );

                        assert.equal(result.status, 200);
                        assert.deepEqual(getList(harness.state, target), [
                            { id: 1, title: "Movie 1" }
                        ]);
                    }
                );
            }
        }
    });

    it("handles concurrent distinct additions to initially null watchlists", async () => {
        for (const target of ["legacy", "profile-one"]) {
            await withHarness(
                { seed: makeNullishSeed(target, "null") },
                async harness => {
                    const results = await Promise.all([
                        harness.request(
                            "POST",
                            addPath,
                            addRequest(target, { id: 1, title: "Movie 1" })
                        ),
                        harness.request(
                            "POST",
                            addPath,
                            addRequest(target, { id: 2, title: "Movie 2" })
                        )
                    ]);

                    assert.deepEqual(
                        results.map(result => result.status),
                        [200, 200]
                    );
                    assert.equal(getList(harness.state, target).length, 2);
                }
            );
        }
    });

    it("prevents concurrent duplicates when initializing null watchlists", async () => {
        for (const target of ["legacy", "profile-one"]) {
            await withHarness(
                { seed: makeNullishSeed(target, "null") },
                async harness => {
                    const results = await Promise.all([
                        harness.request(
                            "POST",
                            addPath,
                            addRequest(target, { id: 123, title: "Movie 123" })
                        ),
                        harness.request(
                            "POST",
                            addPath,
                            addRequest(target, { id: "123", title: "Movie 123 copy" })
                        )
                    ]);

                    assert.deepEqual(
                        results.map(result => result.status),
                        [200, 200]
                    );
                    assert.equal(getList(harness.state, target).length, 1);
                    assert.equal(
                        results.filter(
                            result => result.body.message === "Movie already in watchlist"
                        ).length,
                        1
                    );
                }
            );
        }
    });

    it("enforces the cap after initializing a missing or null list", async () => {
        for (const target of ["legacy", "profile-one"]) {
            for (const kind of ["missing", "null"]) {
                await withHarness(
                    { seed: makeNullishSeed(target, kind) },
                    async harness => {
                        for (let id = 1; id <= 99; id += 1) {
                            const result = await harness.request(
                                "POST",
                                addPath,
                                addRequest(target, { id, title: `Movie ${id}` })
                            );

                            assert.equal(result.status, 200);
                        }

                        const hundredth = await harness.request(
                            "POST",
                            addPath,
                            addRequest(target, { id: 100, title: "Movie 100" })
                        );
                        const hundredFirst = await harness.request(
                            "POST",
                            addPath,
                            addRequest(target, { id: 101, title: "Movie 101" })
                        );

                        assert.equal(hundredth.status, 200);
                        assert.equal(hundredFirst.status, 409);
                        assert.deepEqual(hundredFirst.body, {
                            message: "Watchlist limit reached"
                        });
                        assert.equal(getList(harness.state, target).length, 100);
                    }
                );
            }
        }
    });

    it("treats numeric and string IDs as duplicates in either direction", async () => {
        for (const [storedId, incomingId] of [[123, "123"], ["123", 123]]) {
            await withHarness(
                { seed: makeSeed("legacy", [{ id: storedId, title: "Existing" }]) },
                async harness => {
                    const result = await harness.request(
                        "POST",
                        addPath,
                        addRequest("legacy", { id: incomingId, title: "Duplicate" })
                    );

                    assert.equal(result.status, 200);
                    assert.deepEqual(result.body, {
                        message: "Movie already in watchlist"
                    });
                    assert.equal(harness.state.watchlist.length, 1);
                }
            );
        }
    });

    it("applies the legacy limit when profileId is omitted", async () => {
        await withHarness(
            { seed: makeSeed("legacy", makeMovies(99)) },
            async harness => {
                const result = await harness.request("POST", addPath, {
                    movie: { id: 1000, title: "Movie 1000" }
                });

                assert.equal(result.status, 200);
                assert.equal(harness.state.watchlist.length, 100);
            }
        );
    });

    it("enforces each profile limit independently", async () => {
        const seed = makeSeed("legacy", [], [
            {
                _id: profileOneId,
                name: "Profile One",
                watchlist: makeMovies(100)
            },
            {
                _id: profileTwoId,
                name: "Profile Two",
                watchlist: makeMovies(99)
            }
        ]);

        await withHarness({ seed }, async harness => {
            const result = await harness.request(
                "POST",
                addPath,
                addRequest("profile-two", { id: 1000, title: "Movie 1000" })
            );

            assert.equal(result.status, 200);
            assert.equal(harness.state.profiles[0].watchlist.length, 100);
            assert.equal(harness.state.profiles[1].watchlist.length, 100);
        });
    });

    it("returns the duplicate response for concurrent numeric/string IDs", async () => {
        for (const target of ["legacy", "profile-one"]) {
            await withHarness(
                { seed: makeSeed(target, makeMovies(99)) },
                async harness => {
                    const results = await Promise.all([
                        harness.request(
                            "POST",
                            addPath,
                            addRequest(target, { id: 100, title: "Movie 100" })
                        ),
                        harness.request(
                            "POST",
                            addPath,
                            addRequest(target, { id: "100", title: "Movie 100 copy" })
                        )
                    ]);

                    assert.deepEqual(
                        results.map(result => result.status).sort(),
                        [200, 200]
                    );
                    assert.equal(getList(harness.state, target).length, 100);
                    assert.equal(
                        results.filter(
                            result => result.body.message === "Movie already in watchlist"
                        ).length,
                        1
                    );
                }
            );
        }
    });

    it("returns 401 for an unauthenticated add", async () => {
        await withHarness(
            { seed: makeSeed("legacy", []), authenticated: false },
            async harness => {
                const result = await harness.request(
                    "POST",
                    addPath,
                    addRequest("legacy", { id: 1, title: "Movie 1" })
                );

                assert.equal(result.status, 401);
                assert.deepEqual(result.body, { message: "Authentication required" });
                assert.equal(harness.state.watchlist.length, 0);
            }
        );
    });

    it("rejects a profile not owned by the authenticated user", async () => {
        await withHarness(
            { seed: makeSeed("profile-one", []) },
            async harness => {
                const result = await harness.request(
                    "POST",
                    addPath,
                    addRequest("profile-one", { id: 1, title: "Movie 1" }, "other-profile")
                );

                assert.equal(result.status, 404);
                assert.deepEqual(result.body, { message: "Profile not found" });
                assert.equal(harness.state.profiles[0].watchlist.length, 0);
            }
        );
    });

    it("preserves the missing-profile response for an invalid profile ID", async () => {
        await withHarness(
            { seed: makeSeed("profile-one", []) },
            async harness => {
                const result = await harness.request(
                    "POST",
                    addPath,
                    addRequest("profile-one", { id: 1, title: "Movie 1" }, "not-a-profile-id")
                );

                assert.equal(result.status, 404);
                assert.deepEqual(result.body, { message: "Profile not found" });
            }
        );
    });

    it("preserves movie validation responses for missing or malformed movie data", async () => {
        await withHarness(
            { seed: makeSeed("legacy", []) },
            async harness => {
                for (const body of [
                    { profileId: null },
                    { profileId: null, movie: null },
                    { profileId: null, movie: [] },
                    { profileId: null, movie: { id: "not-numeric" } }
                ]) {
                    const result = await harness.request("POST", addPath, body);
                    assert.equal(result.status, 400);
                    assert.deepEqual(result.body, {
                        message: "Valid movie details and movie ID are required"
                    });
                }
            }
        );
    });

    it("returns client errors for missing, empty, and unsupported add bodies", async () => {
        await withHarness(
            { seed: makeSeed("legacy", []) },
            async harness => {
                const missing = await harness.request("POST", addPath);
                const emptyJson = await harness.request("POST", addPath, "", {
                    contentType: "application/json",
                    raw: true
                });
                const unsupported = await harness.request("POST", addPath, "not-json", {
                    contentType: "text/plain",
                    raw: true
                });

                assert.equal(missing.status, 400);
                assert.equal(emptyJson.status, 400);
                assert.equal(unsupported.status, 415);
                assert.deepEqual(missing.body, {
                    message: "Valid movie details and movie ID are required"
                });
                assert.deepEqual(emptyJson.body, missing.body);
                assert.deepEqual(unsupported.body, {
                    message: "Content-Type must be application/json"
                });
                assert.equal(harness.state.watchlist.length, 0);
            }
        );
    });

    it("preserves the 50 KB movie payload limit", async () => {
        await withHarness(
            { seed: makeSeed("legacy", []) },
            async harness => {
                const result = await harness.request(
                    "POST",
                    addPath,
                    addRequest("legacy", {
                        id: 1,
                        title: "x".repeat(50001)
                    })
                );

                assert.equal(result.status, 400);
                assert.deepEqual(result.body, { message: "Movie data is too large" });
            }
        );
    });

    it("returns the legacy watchlist for an omitted or null profileId", async () => {
        const movies = [{ id: 1, title: "Legacy movie" }];

        await withHarness(
            { seed: makeSeed("legacy", movies) },
            async harness => {
                for (const suffix of ["", "?profileId=null"]) {
                    const result = await harness.request(
                        "GET",
                        `${watchlistPath}${suffix}`
                    );

                    assert.equal(result.status, 200);
                    assert.deepEqual(result.body, { watchlist: movies });
                }
            }
        );
    });

    it("returns the selected owned profile watchlist", async () => {
        const movies = [{ id: 2, title: "Profile movie" }];

        await withHarness(
            { seed: makeSeed("profile-one", movies) },
            async harness => {
                const result = await harness.request(
                    "GET",
                    `${watchlistPath}?profileId=${profileOneId}`
                );

                assert.equal(result.status, 200);
                assert.deepEqual(result.body, { watchlist: movies });
            }
        );
    });

    it("preserves profile isolation when removing a movie", async () => {
        const seed = makeSeed("profile-one", [{ id: 1, title: "Profile One movie" }], [
            {
                _id: profileTwoId,
                name: "Profile Two",
                watchlist: [{ id: 2, title: "Profile Two movie" }]
            }
        ]);

        await withHarness({ seed }, async harness => {
            const result = await harness.request("POST", "/api/watchlist/remove", {
                movieId: 1,
                profileId: profileOneId
            });

            assert.equal(result.status, 200);
            assert.deepEqual(result.body, { message: "Removed from watchlist" });
            assert.equal(harness.state.profiles[0].watchlist.length, 0);
            assert.deepEqual(harness.state.profiles[1].watchlist, [
                { id: 2, title: "Profile Two movie" }
            ]);
        });
    });

    it("preserves legacy removal when profileId is null", async () => {
        await withHarness(
            { seed: makeSeed("legacy", [{ id: 1, title: "Legacy movie" }]) },
            async harness => {
                const result = await harness.request("POST", "/api/watchlist/remove", {
                    movieId: 1,
                    profileId: null
                });

                assert.equal(result.status, 200);
                assert.deepEqual(result.body, { message: "Removed from watchlist" });
                assert.equal(harness.state.watchlist.length, 0);
            }
        );
    });
});
