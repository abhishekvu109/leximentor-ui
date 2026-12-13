import apiClient from '../api/apiClient';
import { ENDPOINTS } from '../api/endpoints';

const W = ENDPOINTS.WEALTH;

/**
 * Client for wealth-service (/api/wealth/**). Every record call takes/returns a list,
 * matching the backend's add/update/delete contract.
 */
const crud = (base, search) => ({
    search: (username, filter = {}) => apiClient.post(search, { username, ...filter }),
    create: (items) => apiClient.post(base, items),
    update: (items) => apiClient.put(base, items),
    remove: (items) => apiClient.delete(base, { data: items }),
    get: (refId) => apiClient.get(`${base}/${refId}`),
});

const wealthService = {
    assets: {
        ...crud(W.ASSETS, W.ASSET_SEARCH),
        updateValuations: (items) => apiClient.patch(W.ASSET_VALUATIONS, items),
    },
    incomes: crud(W.INCOMES, W.INCOME_SEARCH),
    liabilities: crud(W.LIABILITIES, W.LIABILITY_SEARCH),
    goals: crud(W.GOALS, W.GOAL_SEARCH),

    getProfile: (username) => apiClient.get(W.PROFILE, { params: { username } }),
    saveProfile: (profile) => apiClient.put(W.PROFILE, profile),

    getDashboard: (username, projectionYears = 10) =>
        apiClient.get(W.DASHBOARD, { params: { username, projectionYears } }),
    getRecommendations: (username) => apiClient.get(W.RECOMMENDATIONS, { params: { username } }),
    getSurplusPlan: (username) => apiClient.get(W.SURPLUS_PLAN, { params: { username } }),
    getProjection: (username, years = 10) => apiClient.get(W.PROJECTION, { params: { username, years } }),

    captureSnapshot: (username) => apiClient.post(W.SNAPSHOTS, null, { params: { username } }),
    getSnapshots: (username, from, to) => apiClient.get(W.SNAPSHOTS, { params: { username, from, to } }),
};

export default wealthService;
