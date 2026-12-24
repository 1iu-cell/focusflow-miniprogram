const crypto = require('node:crypto');

const AUTH_SECRET = process.env.AUTH_SECRET || 'focusflow-dev-secret-change-in-prod';
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function toBase64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function fromBase64Url(input) {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signToken(payload) {
  const data = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS
  };
  const encoded = toBase64Url(JSON.stringify(data));
  const sig = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(fromBase64Url(encoded));
    if (!payload.userId || (payload.exp && payload.exp < Date.now())) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

async function resolveWechatOpenId(code) {
  const appid = process.env.WX_APPID;
  const secret = process.env.WX_SECRET;
  if (!appid || !secret || !code) {
    return null;
  }
  const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${encodeURIComponent(
    appid
  )}&secret=${encodeURIComponent(secret)}&js_code=${encodeURIComponent(
    code
  )}&grant_type=authorization_code`;
  const resp = await fetch(url);
  if (!resp.ok) return null;
  const data = await resp.json();
  return data.openid || null;
}

module.exports = {
  signToken,
  verifyToken,
  resolveWechatOpenId
};
