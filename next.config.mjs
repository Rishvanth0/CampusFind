// Allow multipart overhead above the item-photos bucket's 5 MiB limit.
/** @type {import('next').NextConfig} */
export default {
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};
