import http from 'k6/http';
import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const API = __ENV.API_BASE_URL || 'https://agri-one-5mrb.onrender.com/api/v1';
const WEBSITE = __ENV.WEBSITE_URL || 'https://agri-one.in/products';
const apiLatency = new Trend('api_latency', true);
const websiteLatency = new Trend('website_latency', true);
const imageLatency = new Trend('cloudinary_image_latency', true);
const apiStatus200 = new Counter('api_status_200');
const apiStatus429 = new Counter('api_status_429');
const apiStatus5xx = new Counter('api_status_5xx');
const apiStatusNetworkError = new Counter('api_status_network_error');
const apiStatusOther = new Counter('api_status_other');
const websiteStatus200 = new Counter('website_status_200');
const websiteStatus429 = new Counter('website_status_429');
const websiteStatus5xx = new Counter('website_status_5xx');
const websiteStatusNetworkError = new Counter('website_status_network_error');
const websiteStatusOther = new Counter('website_status_other');
const imageStatus200 = new Counter('image_status_200');
const imageStatusFailure = new Counter('image_status_failure');

export const options = {
  scenarios: {
    api_web_10: { executor: 'per-vu-iterations', exec: 'wave10', vus: 10, iterations: 1, startTime: '0s', maxDuration: '45s' },
    api_web_50: { executor: 'per-vu-iterations', exec: 'wave50', vus: 50, iterations: 1, startTime: '65s', maxDuration: '45s' },
    api_web_100: { executor: 'per-vu-iterations', exec: 'wave100', vus: 100, iterations: 1, startTime: '130s', maxDuration: '45s' },
    api_web_500: { executor: 'per-vu-iterations', exec: 'wave500', vus: 500, iterations: 1, startTime: '195s', maxDuration: '60s' },
    cloudinary_images_10: { executor: 'per-vu-iterations', exec: 'imageWave', vus: 10, iterations: 1, startTime: '260s', maxDuration: '45s' },
  },
  thresholds: {
    checks: ['rate>0.95'],
    http_req_failed: ['rate<0.05'],
  },
};

function recordStatus(prefix, response) {
  if (prefix === 'image') {
    (response.status === 200 ? imageStatus200 : imageStatusFailure).add(1);
    return;
  }
  const status = response.status;
  const metric = status === 200 ? `${prefix}Status200`
    : status === 429 ? `${prefix}Status429`
      : status === 0 ? `${prefix}StatusNetworkError`
        : status >= 500 ? `${prefix}Status5xx`
          : `${prefix}StatusOther`;
  const counters = {
    apiStatus200, apiStatus429, apiStatus5xx, apiStatusNetworkError, apiStatusOther,
    websiteStatus200, websiteStatus429, websiteStatus5xx, websiteStatusNetworkError, websiteStatusOther,
    imageStatus200, imageStatusFailure,
  };
  counters[metric]?.add(1);
}

function requestWave(size) {
  const api = http.get(`${API}/catalog/products?page=1&pageSize=1`, {
    timeout: '40s',
    tags: { service: 'catalog-api', stage: String(size) },
  });
  apiLatency.add(api.timings.duration);
  recordStatus('api', api);
  check(api, { 'catalog API returns 200': (response) => response.status === 200 });

  const website = http.get(WEBSITE, {
    timeout: '40s',
    tags: { service: 'website', stage: String(size) },
  });
  websiteLatency.add(website.timings.duration);
  recordStatus('website', website);
  check(website, { 'website product listing returns 200': (response) => response.status === 200 });
}

export function wave10() { requestWave(10); }
export function wave50() { requestWave(50); }
export function wave100() { requestWave(100); }
export function wave500() { requestWave(500); }

export function imageWave() {
  const catalogue = http.get(`${API}/catalog/products?page=1&pageSize=1`, {
    timeout: '40s',
    tags: { service: 'catalog-api', stage: 'image' },
  });
  apiLatency.add(catalogue.timings.duration);
  recordStatus('api', catalogue);
  check(catalogue, { 'catalog API returns 200 for image lookup': (response) => response.status === 200 });
  if (catalogue.status !== 200) return;

  const catalogueBody = catalogue.json();
  const imageUrl = catalogueBody?.data?.[0]?.imageUrl;
  const isCloudinaryUrl = typeof imageUrl === 'string'
    && /^https:\/\/res\.cloudinary\.com\//i.test(imageUrl);
  check({ isCloudinaryUrl }, { 'product image uses Cloudinary': (value) => value.isCloudinaryUrl });
  if (!isCloudinaryUrl) return;

  const image = http.get(imageUrl, { timeout: '40s', tags: { service: 'cloudinary-image' } });
  imageLatency.add(image.timings.duration);
  recordStatus('image', image);
  check(image, { 'Cloudinary product image returns 200': (response) => response.status === 200 });
}
