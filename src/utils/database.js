import mongoose from 'mongoose';

/** Commits every write made with the given session, or none of them. Needs a replica set (Atlas always is one). */
export async function withTransaction(work) {
  let result;
  await mongoose.connection.transaction(async (session) => {
    result = await work(session);
  });
  return result;
}

export const isDuplicateKey = (error, field) =>
  error?.code === 11000 && (!field || Object.hasOwn(error.keyPattern ?? {}, field));
