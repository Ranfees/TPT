const mongoose = require("mongoose");

const isTransactionUnsupportedError = (error) => {
  if (!error) return false;
  const msg = String(error.message || "");
  return (
    error.code === 20 ||
    error.codeName === "IllegalOperation" ||
    msg.includes("Transaction numbers are only allowed on a replica set") ||
    msg.includes("Sessions are not supported")
  );
};

/**
 * Executes work inside a MongoDB transaction when supported (Atlas / replica set),
 * falling back cleanly to non-transactional execution on standalone instances.
 */
const runInTransaction = async (work) => {
  let session = null;
  try {
    session = await mongoose.startSession();
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      return await work(null);
    }
    throw error;
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

const round2 = (num) => Math.round((Number(num) + Number.EPSILON) * 100) / 100;
const round4 = (num) => Math.round((Number(num) + Number.EPSILON) * 10000) / 10000;

module.exports = {
  runInTransaction,
  round2,
  round4,
};
