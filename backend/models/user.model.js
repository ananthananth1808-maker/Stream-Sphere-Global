import mongoose from 'mongoose';

const userschema = mongoose.Schema({
    username: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },

    role: {
        type: String,
        enum: ["user", "admin"],
        default: "user"
    },

    watchlist: [{ type: Object }],
    profiles: [{
        name: { type: String },
        image: { type: String },
        watchlist: [{ type: Object }]
    }]
});
// Use existing model if already compiled to avoid OverwriteModelError in watch/dev
const User = (mongoose.models && mongoose.models.User) ? mongoose.models.User : mongoose.model('User', userschema);

export default User;