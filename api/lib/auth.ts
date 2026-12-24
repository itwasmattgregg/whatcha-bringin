import jwt from 'jsonwebtoken';

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is missing. Please add it to .env.local');
}

const JWT_SECRET = process.env.JWT_SECRET;

export function generateToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '30d',
  });
}

export function verifyToken(token: string): { userId: string } {
  const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  if (typeof decoded === 'string' || typeof decoded.userId !== 'string') {
    throw new Error('Invalid token');
  }
  return { userId: decoded.userId };
}
