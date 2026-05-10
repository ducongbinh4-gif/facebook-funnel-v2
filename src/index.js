import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import session from 'express-session';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';

import { supabase } from './supabase.js';
import { registerUser, loginUser } from './auth.js';
import { publishToPage, commentOnPost } from './facebook.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const upload = multer({ storage: multer.memoryStorage() });
const port = process.env.PORT || 3000;

app.set('trust proxy', 1);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '30mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET || 'facebook-funnel-v2-secret',
  resave: false,
  saveUninitialized: false,
  proxy: true,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: 1000 * 60 * 60 * 24 * 7
  }
}));

function publicFile(file) {
  return path.resolve(__dirname, '../public', file);
}

function requirePageLogin(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  next();
}

function requireApiLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({
      ok: false,
      needLogin: true,
      error: 'Bạn cần đăng nhập lại'
    });
  }

  next();
}

function normalizeAccount(account) {
  return {
    id: account.id,
    type: account.type,
    name: account.name,
    pageId: account.page_id || '',
    accessToken: account.access_token || '',
    profileUrl: account.profile_url || '',
    createdAt: account.created_at || ''
  };
}

app.get('/', (req, res) => {
  res.redirect('/dashboard');
});

app.get('/login', (req, res) => {
  res.sendFile(publicFile('login.html'));
});

app.get('/register', (req, res) => {
  res.sendFile(publicFile('register.html'));
});

app.get('/dashboard', requirePageLogin, (req, res) => {
  res.sendFile(publicFile('dashboard.html'));
});

app.post('/register', async (req, res) => {
  try {
    const username = req.body.username?.trim();
    const password = req.body.password;

    await registerUser(username, password);

    res.redirect('/login');
  } catch (error) {
    res.status(400).send(error.message);
  }
});

app.post('/login', async (req, res) => {
  try {
    const username = req.body.username?.trim();
    const password = req.body.password;

    const user = await loginUser(username, password);

    req.session.user = user;

    req.session.save(() => {
      res.redirect('/dashboard');
    });
  } catch (error) {
    res.status(400).send(error.message);
  }
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

app.get('/api/me', requireApiLogin, (req, res) => {
  res.json({
    ok: true,
    user: req.session.user
  });
});

app.get('/api/accounts', requireApiLogin, async (req, res) => {
  const { data, error } = await supabase
    .from('social_accounts')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return res.status(500).json({
      ok: false,
      error: error.message
    });
  }

  res.json({
    ok: true,
    accounts: (data || []).map((account) => {
      const acc = normalizeAccount(account);

      return {
        ...acc,
        accessToken: acc.accessToken ? '********' : ''
      };
    })
  });
});

app.post('/api/accounts', requireApiLogin, async (req, res) => {
  const { type, name, pageId, accessToken, profileUrl } = req.body;

  if (!type || !name) {
    return res.status(400).json({
      ok: false,
      error: 'Thiếu loại hoặc tên'
    });
  }

  if (type === 'page' && (!pageId || !accessToken)) {
    return res.status(400).json({
      ok: false,
      error: 'Page cần Page ID và Page Access Token'
    });
  }

  if (type === 'personal' && !profileUrl) {
    return res.status(400).json({
      ok: false,
      error: 'Facebook cá nhân cần link profile'
    });
  }

  const account = {
    id: `acc-${Date.now()}`,
    type,
    name,
    page_id: pageId || '',
    access_token: accessToken || '',
    profile_url: profileUrl || ''
  };

  const { error } = await supabase
    .from('social_accounts')
    .insert(account);

  if (error) {
    return res.status(500).json({
      ok: false,
      error: error.message
    });
  }

  res.json({
    ok: true
  });
});

app.delete('/api/accounts/:id', requireApiLogin, async (req, res) => {
  const { error } = await supabase
    .from('social_accounts')
    .delete()
    .eq('id', req.params.id);

  if (error) {
    return res.status(500).json({
      ok: false,
      error: error.message
    });
  }

  res.json({
    ok: true
  });
});

app.post('/api/upload', requireApiLogin, upload.array('images', 10), async (req, res) => {
  try {
    const urls = [];

    for (const file of req.files || []) {
      const ext = path.extname(file.originalname) || '.jpg';
      const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;

      const { error } = await supabase.storage
        .from('post-images')
        .upload(fileName, file.buffer, {
          contentType: file.mimetype,
          upsert: true
        });

      if (error) {
        throw new Error(error.message);
      }

      const { data } = supabase.storage
        .from('post-images')
        .getPublicUrl(fileName);

      urls.push(data.publicUrl);
    }

    res.json({
      ok: true,
      urls
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error.message
    });
  }
});

app.get('/api/posts', requireApiLogin, async (req, res) => {
  const { data, error } = await supabase
    .from('scheduled_posts')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return res.status(500).json({
      ok: false,
      error: error.message
    });
  }

  res.json({
    ok: true,
    posts: data || []
  });
});

app.post('/api/posts', requireApiLogin, async (req, res) => {
  const {
    accountId,
    scheduledAt,
    message,
    link,
    images = [],
    comments = []
  } = req.body;

  if (!accountId) {
    return res.status(400).json({
      ok: false,
      error: 'Chưa chọn nơi đăng'
    });
  }

  if (!message) {
    return res.status(400).json({
      ok: false,
      error: 'Thiếu nội dung'
    });
  }

  const post = {
    id: `post-${Date.now()}`,
    account_id: accountId,
    scheduled_at: scheduledAt || '',
    message,
    link: link || '',
    images,
    comments: comments.filter(Boolean).slice(0, 3),
    status: 'waiting'
  };

  const { error } = await supabase
    .from('scheduled_posts')
    .insert(post);

  if (error) {
    return res.status(500).json({
      ok: false,
      error: error.message
    });
  }

  res.json({
    ok: true,
    post
  });
});

app.delete('/api/posts/:id', requireApiLogin, async (req, res) => {
  const { error } = await supabase
    .from('scheduled_posts')
    .delete()
    .eq('id', req.params.id);

  if (error) {
    return res.status(500).json({
      ok: false,
      error: error.message
    });
  }

  res.json({
    ok: true
  });
});

async function publishPost(post) {
  const { data: account, error } = await supabase
    .from('social_accounts')
    .select('*')
    .eq('id', post.account_id)
    .single();

  if (error || !account) {
    throw new Error('Không tìm thấy nơi đăng');
  }

  const acc = normalizeAccount(account);

  if (acc.type !== 'page') {
    return {
      manual: true,
      profileUrl: acc.profileUrl,
      content: post.link ? `${post.message}\n\n${post.link}` : post.message
    };
  }

  const result = await publishToPage({
    pageId: acc.pageId,
    accessToken: acc.accessToken,
    message: post.message,
    link: post.link,
    imageUrls: post.images || []
  });

  const postId = result.post_id || result.id;
  const commentResults = [];

  for (const comment of (post.comments || []).filter(Boolean).slice(0, 3)) {
    if (postId) {
      const commentResult = await commentOnPost({
        postId,
        message: comment,
        accessToken: acc.accessToken
      });

      commentResults.push(commentResult);
    }
  }

  return {
    result,
    commentResults
  };
}

app.post('/api/post-now', requireApiLogin, async (req, res) => {
  const historyPostId = `post-${Date.now()}`;

  try {
    const post = {
      id: historyPostId,
      account_id: req.body.accountId,
      message: req.body.message,
      link: req.body.link || '',
      images: req.body.images || [],
      comments: (req.body.comments || []).filter(Boolean).slice(0, 3),
      scheduled_at: new Date().toISOString(),
      status: 'posting'
    };

    if (!post.account_id) {
      return res.status(400).json({
        ok: false,
        error: 'Chưa chọn nơi đăng'
      });
    }

    if (!post.message) {
      return res.status(400).json({
        ok: false,
        error: 'Thiếu nội dung'
      });
    }

    const result = await publishPost(post);

    await supabase.from('scheduled_posts').insert({
      id: post.id,
      account_id: post.account_id,
      scheduled_at: post.scheduled_at,
      message: post.message,
      link: post.link,
      images: post.images,
      comments: post.comments,
      status: result.manual ? 'manual' : 'posted',
      facebook_result: result,
      error: null,
      posted_at: new Date().toISOString()
    });

    res.json({
      ok: true,
      ...result
    });
  } catch (error) {
    await supabase.from('scheduled_posts').insert({
      id: historyPostId,
      account_id: req.body.accountId || '',
      scheduled_at: new Date().toISOString(),
      message: req.body.message || '',
      link: req.body.link || '',
      images: req.body.images || [],
      comments: req.body.comments || [],
      status: 'error',
      facebook_result: null,
      error: JSON.stringify(error.response?.data || error.message),
      posted_at: null
    });

    res.status(500).json({
      ok: false,
      error: error.response?.data || error.message
    });
  }
});

setInterval(async () => {
  const { data: posts } = await supabase
    .from('scheduled_posts')
    .select('*')
    .eq('status', 'waiting');

  const now = Date.now();

  for (const post of posts || []) {
    if (!post.scheduled_at) continue;

    const scheduledTime = new Date(post.scheduled_at).getTime();

    if (Number.isNaN(scheduledTime) || scheduledTime > now) continue;

    try {
      const result = await publishPost(post);

      await supabase
        .from('scheduled_posts')
        .update({
          status: 'posted',
          posted_at: new Date().toISOString(),
          facebook_result: result,
          error: null
        })
        .eq('id', post.id);
    } catch (error) {
      await supabase
        .from('scheduled_posts')
        .update({
          status: 'error',
          error: JSON.stringify(error.response?.data || error.message)
        })
        .eq('id', post.id);
    }
  }
}, 60 * 1000);

app.listen(port, () => {
  console.log(`Server running: http://localhost:${port}`);
});