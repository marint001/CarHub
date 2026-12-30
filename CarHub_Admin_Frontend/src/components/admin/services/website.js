import api from './api';

const url = '/api/website/staff/footer/';

// {about, bottom, columns: [{title, links: [{label, url}]}]}; saving replaces the whole footer
export const getFooter = async () => (await api.get(url)).data;
export const saveFooter = async (footer) => (await api.put(url, footer)).data;
