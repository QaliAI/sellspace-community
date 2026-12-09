class PayloadTooLargeError extends Error {
  constructor(limitBytes) {
    super('Payload too large');
    this.name = 'PayloadTooLargeError';
    this.status = 413;
    this.limitBytes = limitBytes;
  }
}

function readLimitedBody(request, maxBytes) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      callback(value);
    };

    const declared = Number(request.headers?.['content-length'] || request.headers?.['Content-Length'] || 0);
    if (Number.isFinite(declared) && declared > maxBytes) {
      finish(reject, new PayloadTooLargeError(maxBytes));
      return;
    }

    const chunks = [];
    let size = 0;
    request.on('data', (chunk) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.length;
      if (size > maxBytes) {
        finish(reject, new PayloadTooLargeError(maxBytes));
        return;
      }
      chunks.push(buffer);
    });
    request.on('end', () => finish(resolve, Buffer.concat(chunks).toString('utf8')));
    request.on('error', (error) => finish(reject, error));
  });
}

module.exports = {
  PayloadTooLargeError,
  readLimitedBody,
};
