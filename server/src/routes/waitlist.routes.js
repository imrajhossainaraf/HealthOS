import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { collections } from "../db.js";
import { validate, waitlistSchema } from "../validation.js";

export const waitlistRouter = Router();

const waitlistLimiter = rateLimit({
  windowMs: 60 * 60_000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many submissions — please try again later." },
});

waitlistRouter.post("/", waitlistLimiter, validate(waitlistSchema), async (req, res, next) => {
  try {
    const email = req.valid.email.toLowerCase();
    const now = new Date();
    await collections.partnerWaitlist().updateOne(
      { email },
      {
        $set: {
          organization: req.valid.organization,
          orgType: req.valid.orgType,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true }
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});
