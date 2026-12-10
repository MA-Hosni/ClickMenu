/* Legacy URL/data migration is intentionally disabled: uploaded photos now use
 * opaque IDs, and disposable catalogs/buckets must be reset instead. */
console.error("Legacy image transfer is no longer supported. Use the guarded disposable image reset before applying the image lifecycle migration.");
process.exitCode = 1;
