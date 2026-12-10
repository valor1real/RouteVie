import process from "node:process";

import jwt from "jsonwebtoken";

// ==========================================
// VERIFY AUTHENTICATION TOKEN
// ==========================================

export function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      status: "error",

      message: "Authentication token required.",
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.auth = decoded;

    next();
  } catch {
    return res.status(401).json({
      status: "error",

      message: "Invalid or expired authentication token.",
    });
  }
}

// ==========================================
// VERIFY USER ROLE
// ==========================================

export function requireRole(role) {
  return (req, res, next) => {
    if (!req.auth || req.auth.role !== role) {
      return res.status(403).json({
        status: "error",

        message: "You do not have permission to access this resource.",
      });
    }

    next();
  };
}
