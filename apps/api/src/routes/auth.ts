import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { config } from '../config.js';
import { db, users, generateId } from '../db/drizzle.js';
import { eq } from 'drizzle-orm';
import { signToken, verifyToken } from '../lib/jwt.js';

export async function authRoutes(fastify: FastifyInstance) {
  // GitHub OAuth initiation
  fastify.get('/auth/github', async (request: FastifyRequest, reply: FastifyReply) => {
    const redirectUri = config.github.callbackUrl;
    // Request repo scope for private repos, and read:user for user info
    const scopes = 'repo read:user';
    const githubAuthUrl = `https://github.com/login/oauth/authorize?client_id=${config.github.clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scopes)}`;
    fastify.log.info(`Initiating GitHub OAuth with scopes: ${scopes}`);
    return reply.redirect(githubAuthUrl);
  });

  // GitHub OAuth callback
  fastify.get('/auth/github/callback', async (request: FastifyRequest, reply: FastifyReply) => {
    const { code } = request.query as { code?: string };
    if (!code) {
      return reply.status(400).send({ error: 'Missing authorization code' });
    }

    try {
      // Exchange code for token
      const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          client_id: config.github.clientId,
          client_secret: config.github.clientSecret,
          code,
        }),
      });

      const tokenData = (await tokenResponse.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };
      
      if (tokenData.error) {
        return reply.status(400).send({ error: tokenData.error_description });
      }

      if (!tokenData.access_token) {
        return reply.status(400).send({ error: 'Failed to get access token' });
      }

      // Get user info from GitHub
      const userResponse = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });
      
      if (!userResponse.ok) {
        const errorText = await userResponse.text();
        fastify.log.error(`Failed to fetch user from GitHub: ${errorText}`);
        return reply.status(userResponse.status).send({ 
          error: 'Failed to fetch user info from GitHub',
          details: errorText,
        });
      }
      
      const userData = (await userResponse.json()) as {
        id: number;
        login: string;
        email?: string;
        avatar_url?: string;
      };
      
      fastify.log.info(`GitHub user authenticated: ${userData.login} (ID: ${userData.id})`);
      
      // Verify token scopes by checking what repos we can access
      // This is a quick test - if we can't access repos, the token might lack 'repo' scope
      const testReposResponse = await fetch('https://api.github.com/user/repos?per_page=1', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });
      
      if (!testReposResponse.ok && testReposResponse.status === 403) {
        fastify.log.warn('GitHub token might lack "repo" scope - repos API returned 403');
      } else if (testReposResponse.ok) {
        const testRepos = await testReposResponse.json();
        fastify.log.info(`Token verified - can access repos (test returned ${testRepos.length} repo(s))`);
      }

      // Create or update user in database
      const githubIdStr = userData.id.toString();
      let existingUser;
      try {
        const existingUsers = await db.select().from(users).where(eq(users.githubId, githubIdStr)).limit(1);
        existingUser = existingUsers[0];
      } catch (dbError) {
        fastify.log.error({ err: dbError }, 'Database query error');
        throw new Error(`Database query failed: ${dbError instanceof Error ? dbError.message : String(dbError)}`);
      }
      
      let user;
      if (existingUser) {
        // Update existing user
        const updatedUsers = await db.update(users)
          .set({
            username: userData.login,
            email: userData.email,
            avatarUrl: userData.avatar_url,
            githubToken: tokenData.access_token, // In production, encrypt this
            updatedAt: new Date(),
          })
          .where(eq(users.githubId, githubIdStr))
          .returning();
        user = updatedUsers[0];
      } else {
        // Create new user
        const userId = generateId();
        const newUsers = await db.insert(users).values({
          id: userId,
          githubId: githubIdStr,
          username: userData.login,
          email: userData.email,
          avatarUrl: userData.avatar_url,
          githubToken: tokenData.access_token, // In production, encrypt this
        }).returning();
        user = newUsers[0];
      }

      // Generate JWT token
      const jwtToken = signToken({
        userId: user.id,
        githubId: user.githubId,
        username: user.username,
      });

      // Redirect to frontend with token
      const frontendUrl = process.env.NEXT_PUBLIC_API_URL?.replace('/api', '') || 'http://localhost:3000';
      return reply.redirect(`${frontendUrl}/auth/callback?token=${jwtToken}`);
    } catch (error) {
      fastify.log.error(error);
      
      // Provide more specific error messages
      if (error instanceof Error && (error.message.includes('denied access') || error.message.includes('not available') || error.message.includes('connection'))) {
        return reply.status(503).send({ 
          error: 'Database connection failed',
          message: 'Unable to connect to the database. Please ensure the database is running and DATABASE_URL is configured correctly.',
          details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
      }
      
      if (error instanceof Error && error.message.includes('database')) {
        return reply.status(500).send({ 
          error: 'Database error',
          message: 'An error occurred while saving user data.',
          details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
      }
      
      // Check if it's a GitHub API error
      if (error instanceof Error && error.message.includes('fetch')) {
        return reply.status(503).send({ 
          error: 'GitHub API error',
          message: 'Unable to communicate with GitHub. Please try again later.',
          details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
      }
      
      return reply.status(500).send({ 
        error: 'Authentication failed',
        message: error instanceof Error ? error.message : 'Failed to authenticate with GitHub',
        details: process.env.NODE_ENV === 'development' ? String(error) : undefined
      });
    }
  });

  // Get current user
  fastify.get('/auth/me', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ error: 'Unauthorized' });
      }

      const token = authHeader.substring(7);
      const payload = verifyToken(token);

      const userResults = await db.select({
        id: users.id,
        githubId: users.githubId,
        username: users.username,
        email: users.email,
        avatarUrl: users.avatarUrl,
      })
        .from(users)
        .where(eq(users.id, payload.userId))
        .limit(1);
      const user = userResults[0];

      if (!user) {
        return reply.status(401).send({ error: 'User not found' });
      }

      return { user };
    } catch (error) {
      return reply.status(401).send({ error: 'Invalid token' });
    }
  });
}

