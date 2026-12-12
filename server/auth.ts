import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { RoleProfile, UserRole } from '../src/types.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : EPHEMERAL_SECRET;
}

export const ROLE_PROFILES: Record<UserRole, RoleProfile> = {
  ops_requester: {
    role: 'ops_requester',
    label: 'Operations Requester',
    actorName: 'Neha Kapoor',
    permissions: [
      'submit_request',
      'reply_conversation',
      'validate_ticket',
      'reopen_ticket',
      'view_all',
    ],
  },
  product_manager: {
    role: 'product_manager',
    label: 'Product Manager',
    actorName: 'Meera Iyer',
    permissions: [
      'submit_request',
      'reply_conversation',
      'manage_prd',
      'approve_prd',
      'resolve_conflict',
      'manage_ticket',
      'submit_feedback',
      'view_all',
    ],
  },
  senior_engineer: {
    role: 'senior_engineer',
    label: 'Senior Engineer',
    actorName: 'Arjun Mehta',
    permissions: [
      'submit_request',
      'reply_conversation',
      'review_pr',
      'merge_pr',
      'run_sandbox_tests',
      'toggle_fault_mode',
      'manage_ticket',
      'submit_feedback',
      'view_all',
    ],
  },
  admin: {
    role: 'admin',
    label: 'Platform Admin',
    actorName: 'Rohan Kulkarni',
    permissions: [
      'submit_request',
      'reply_conversation',
      'manage_prd',
      'approve_prd',
      'resolve_conflict',
      'review_pr',
      'merge_pr',
      'run_sandbox_tests',
      'toggle_fault_mode',
      'manage_ticket',
      'validate_ticket',
      'reopen_ticket',
      'manage_knowledge',
      'submit_feedback',
      'run_evals',
      'reset_workspace',
      'view_all',
    ],
  },
};

export interface AuthSessionPayload {
  role: UserRole;
  actorName: string;
  issuedAt: number;
}

export function issueSessionToken(role: UserRole, customActorName?: string): string {
  const profile = ROLE_PROFILES[role];
  const payload: AuthSessionPayload = {
    role,
    actorName: customActorName?.trim() || profile.actorName,
    issuedAt: Date.now(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): AuthSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as AuthSessionPayload;
    if (!parsed.role || !ROLE_PROFILES[parsed.role]) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthSessionPayload;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please select or refresh your workspace session.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired workspace session token.' });
    return;
  }
  req.auth = payload;
  next();
}

export function requirePermission(permission: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const profile = ROLE_PROFILES[req.auth.role];
    if (!profile.permissions.includes(permission)) {
      res.status(403).json({
        error: `RBAC denied: Role "${profile.label}" lacks "${permission}" permission.`,
        requiredPermission: permission,
        currentRole: req.auth.role,
      });
      return;
    }
    next();
  };
}
