import { NextRequest, NextResponse } from 'next/server';
import { COOKIE, verifySession } from './lib/auth';
export function proxy(req:NextRequest) {
  const p=req.nextUrl.pathname;
  if (p.startsWith('/_vercel/insights/')) return NextResponse.next();
  if (p === '/login' || p === '/api/auth/login' || p === '/manifest.webmanifest' || p.startsWith('/icons/') || /^\/logo\.(png|jpg|jpeg)$/.test(p) || p.startsWith('/_next/') || p === '/apple-touch-icon.png' || p === '/favicon.ico') return NextResponse.next();
  if (verifySession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  return p.startsWith('/api/') ? NextResponse.json({error:'Oturum açmanız gerekiyor.'},{status:401}) : NextResponse.redirect(new URL('/login',req.url));
}
