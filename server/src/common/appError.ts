import type { httpsStatus } from "./httpsStatus.js";
class appError extends Error {
  statusCode: number;
  isOperational: boolean;
  statusText: string;
  constructor(message: string, statusCode = 400, statusText: httpsStatus) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.statusText = statusText;
    Error.captureStackTrace(this, this.constructor);
  }
}
export default appError;
