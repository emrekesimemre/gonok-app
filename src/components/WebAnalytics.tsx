"use client";

import { Analytics, type BeforeSend } from "@vercel/analytics/next";

const sanitizeUrl: BeforeSend = (event) => {
  const url = new URL(event.url, window.location.origin);
  url.pathname = url.pathname.replace(/^\/ogrenciler\/[^/]+/, "/ogrenciler/[id]");
  url.search = "";
  url.hash = "";
  return { ...event, url: url.href };
};

export function WebAnalytics() {
  return <Analytics beforeSend={sanitizeUrl} />;
}
