import axios from 'axios';

// Backend Server Target Options
export const BACKEND_URL_OPTIONS = {
  LOCAL_DEV: 'http://localhost:8080'
};

// Never silently send preview/production traffic to another project.
// Configure VITE_API_BASE_URL in the Vercel environment for each deployment.
const getBaseURL = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/$/, '');
  }
  return import.meta.env.DEV ? BACKEND_URL_OPTIONS.LOCAL_DEV : '';
};

const api = axios.create({
  baseURL: getBaseURL(),
});

api.interceptors.request.use(
  (config) => {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      try {
        const user = JSON.parse(userStr);
        if (user && user.accessToken) {
          config.headers['Authorization'] = `Bearer ${user.accessToken}`;
        }
      } catch (e) {
        console.error('Error parsing stored user', e);
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export default api;
