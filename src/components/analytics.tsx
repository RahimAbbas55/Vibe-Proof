"use client";

import { useEffect, useRef } from "react";
import { identify, track, type ClientEvent, type EventProps } from "@/lib/analytics";

/**
 * Sends an event once when it first renders. A ref guards against repeats, because
 * Next.js keeps visited pages alive and re-runs their effects when you come back.
 */
export function TrackEvent({ event, properties }: { event: ClientEvent; properties?: EventProps }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    track(event, properties);
  }, [event, properties]);
  return null;
}

/**
 * Ties this browser's events to the signed-in user, so the scans someone ran
 * before signing up join their account in the funnel. Only the user id and plan
 * are sent: no email.
 */
export function IdentifyUser({ userId, plan }: { userId: string; plan: "free" | "pro" }) {
  useEffect(() => {
    identify(userId, { plan });
  }, [userId, plan]);
  return null;
}
