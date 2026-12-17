const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

const common = {
    windowMs: 15 * 60 * 1000,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many failed attempts. Try again in 15 minutes." },
};

const loginIpLimiter = rateLimit({ ...common, limit: 20 });

const loginAccountLimiter = rateLimit({
    ...common,
    limit: 5,
    keyGenerator: (req) => {
        const id = String(req.body?.username || req.body?.email || "").trim().toLowerCase();
        return id ? `account:${id}` : ipKeyGenerator(req.ip);
    },
});

module.exports = { loginIpLimiter, loginAccountLimiter };