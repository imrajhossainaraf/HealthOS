// Prescriptions — emailing a medicine schedule to the patient.
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuth } from "../auth.js";
import { validate, prescriptionEmailSchema } from "../validation.js";
import { sendPrescriptionEmail } from "../email.js";

export const prescriptionsRouter = Router();
prescriptionsRouter.use(requireAuth);

const emailScheduleLimiter = rateLimit({
  windowMs: 60 * 60_000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many prescription emails sent — please try again later." },
});

prescriptionsRouter.post(
  "/email",
  emailScheduleLimiter,
  validate(prescriptionEmailSchema),
  async (req, res, next) => {
    try {
      const to = req.valid.to || req.user.email;
      if (!to) return res.status(400).json({ error: "No recipient email on your account" });
      const result = await sendPrescriptionEmail(to, req.valid.prescription, {
        patientName: req.user.name,
      });
      if (!result.sent) return res.status(502).json({ error: "Email could not be sent" });
      res.json({ sent: true, to });
    } catch (err) {
      next(err);
    }
  }
);
