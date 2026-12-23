'use strict';

importScripts('vcdiff.js');

self.addEventListener('message', (event) => {
  const { id, source, patch, expectedSize } = event.data;
  try {
    const result = self.Vcdiff.applyVcdiff(source, patch, expectedSize);
    self.postMessage({ id, result: result.buffer }, [result.buffer]);
  } catch (error) {
    self.postMessage({ id, error: error.message || String(error) });
  }
});
