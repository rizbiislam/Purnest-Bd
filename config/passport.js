const GoogleStrategy = require('passport-google-oauth20').Strategy;
const env = require('./validation');
const User = require('../models/User');

module.exports = function(passport) {
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    passport.use(new GoogleStrategy({
      clientID:     env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      callbackURL:  `${env.APP_URL}/api/auth/google/callback`
    }, async (accessToken, refreshToken, profile, done) => {
      try {
        let user = await User.findByGoogleId(profile.id);
        if (!user) user = await User.createFromGoogle(profile);
        return done(null, user);
      } catch (err) {
        return done(err, null);
      }
    }));
  }

  passport.serializeUser((user, done) => done(null, user.user_id));
  passport.deserializeUser(async (id, done) => {
    try {
      const user = await User.findById(id);
      done(null, user);
    } catch (err) {
      done(err, null);
    }
  });
};
