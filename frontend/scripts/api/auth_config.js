export const authConfig = (token, config = {}) => ({
    ...config,
    headers: {
        ...config.headers,
        Authorization: `Bearer ${token}`
    }
});
