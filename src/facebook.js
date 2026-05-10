import axios from 'axios';

const version = process.env.GRAPH_API_VERSION || 'v25.0';
const baseURL = `https://graph.facebook.com/${version}`;

export async function publishToPage({ pageId, accessToken, message, link, imageUrls = [] }) {
  if (!pageId) throw new Error('Thiếu Page ID');
  if (!accessToken) throw new Error('Thiếu Page Access Token');
  if (!message) throw new Error('Thiếu nội dung bài đăng');

  const finalMessage = link ? `${message}\n\n${link}` : message;

  if (!imageUrls.length) {
    const params = new URLSearchParams();
    params.append('message', finalMessage);
    params.append('access_token', accessToken);
    const { data } = await axios.post(`${baseURL}/${pageId}/feed`, params);
    return data;
  }

  if (imageUrls.length === 1) {
    const params = new URLSearchParams();
    params.append('caption', finalMessage);
    params.append('url', imageUrls[0]);
    params.append('access_token', accessToken);
    const { data } = await axios.post(`${baseURL}/${pageId}/photos`, params);
    return data;
  }

  const mediaIds = [];
  for (const url of imageUrls) {
    const params = new URLSearchParams();
    params.append('url', url);
    params.append('published', 'false');
    params.append('access_token', accessToken);
    const { data } = await axios.post(`${baseURL}/${pageId}/photos`, params);
    mediaIds.push(data.id);
  }

  const params = new URLSearchParams();
  params.append('message', finalMessage);
  params.append('access_token', accessToken);
  mediaIds.forEach((id, index) => {
    params.append(`attached_media[${index}]`, JSON.stringify({ media_fbid: id }));
  });
  const { data } = await axios.post(`${baseURL}/${pageId}/feed`, params);
  return data;
}

export async function commentOnPost({ postId, message, accessToken }) {
  if (!postId) throw new Error('Thiếu postId để comment');
  if (!message) throw new Error('Thiếu nội dung comment');
  if (!accessToken) throw new Error('Thiếu Page Access Token');
  const params = new URLSearchParams();
  params.append('message', message);
  params.append('access_token', accessToken);
  const { data } = await axios.post(`${baseURL}/${postId}/comments`, params);
  return data;
}
