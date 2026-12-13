/** The parts of the Neon Auth session that the backend reads. */
export interface Session {
  access_token: string;
  user: { id: string; email?: string };
}
