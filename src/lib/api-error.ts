import { NextResponse } from 'next/server';
import { DatabasePersistenceError } from './db';

/** An expected, user-facing API error with an HTTP status code. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/**
 * Convert thrown errors into consistent JSON responses.
 * Persistence failures are surfaced as 503 so callers never see a false success.
 */
export function errorResponse(error: unknown, context = 'Request failed'): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof DatabasePersistenceError) {
    console.error(`${context}: persistence failure`, error.cause ?? error);
    return NextResponse.json(
      { error: 'We could not save your changes right now. Please try again in a moment.' },
      { status: 503 }
    );
  }
  console.error(`${context}:`, error);
  return NextResponse.json({ error: 'Failed' }, { status: 500 });
}
