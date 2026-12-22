import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import Joi from "joi";
import { AuthToken, User } from "./models.js";
import { hashPassword, verifyPassword } from "./password.js";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const publicUser = ({ id, email, role }) => ({ id, email, role });
const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });
// Folosit când e-mailul nu există, ca răspunsul să dureze la fel.
const dummyHash = await hashPassword("parola-inexistenta");

export async function authenticate(req, res, next) {
  const [scheme, token] = (req.get("authorization") ?? "").split(" ");
  const record = scheme === "Bearer" && token
    ? await AuthToken.findOne({ where: { tokenHash: sha256(token) }, include: User })
    : null;
  if (!record || record.revokedAt || record.expiresAt <= new Date()) {
    res.set("WWW-Authenticate", "Bearer");
    return fail(res, 401, "UNAUTHENTICATED", "Autentificare necesară.");
  }
  req.user = record.User;
  req.authToken = record;
  next();
}

export const requireRole = (role) => (req, res, next) =>
  req.user.role === role ? next() : fail(res, 403, "FORBIDDEN", "Nu aveți acest drept.");

const credentials = Joi.object({
  email: Joi.string().trim().lowercase().email({ tlds: { allow: false } }).max(200).required(),
  password: Joi.string().min(8).max(200).required(),
}).required();

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  const { value, error } = credentials.validate(req.body);
  if (error) return fail(res, 400, "INVALID_INPUT", "E-mail sau parolă în format invalid.");
  const user = await User.findOne({ where: { email: value.email } });
  const valid = await verifyPassword(value.password, user?.passwordHash ?? dummyHash);
  if (!user || !valid) return fail(res, 401, "BAD_CREDENTIALS", "E-mail sau parolă greșită.");
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await AuthToken.create({ tokenHash: sha256(token), expiresAt, userId: user.id });
  res.json({ token, expiresAt, user: publicUser(user) });
});

authRouter.post("/logout", authenticate, async (req, res) => {
  await req.authToken.update({ revokedAt: new Date() });
  res.status(204).end();
});
