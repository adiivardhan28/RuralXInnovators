module.exports = {
    ensureAuthenticated: function (req, res, next) {
        if (req.session && req.session.user) {
            return next();
        }
        req.session.error = 'Please log in to view that resource';
        res.redirect('/auth/login');
    },
    forwardAuthenticated: function (req, res, next) {
        if (!req.session || !req.session.user) {
            return next();
        }
        res.redirect('/');
    }
};
