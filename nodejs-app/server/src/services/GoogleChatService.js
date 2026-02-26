import { google } from 'googleapis';
import prisma from '../lib/prisma.js';

// ── JSON helpers ─────────────────────────────────────────────
export function parseJsonArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// ── Storage converters ───────────────────────────────────────
export function toReactionStorage(emojiReactionSummaries) {
  if (!Array.isArray(emojiReactionSummaries) || emojiReactionSummaries.length === 0) {
    return null;
  }

  const mapped = emojiReactionSummaries
    .map((item) => ({
      emoji: item?.emoji?.unicode || null,
      count: item?.reactionCount || 0,
      userNames: (item?.users || [])
        .map((u) => u.displayName)
        .filter(Boolean)
    }))
    .filter((item) => item.emoji);

  return mapped.length > 0 ? JSON.stringify(mapped) : null;
}

export function toAttachmentStorage(attachments) {
  if (!Array.isArray(attachments) || attachments.length === 0) {
    return null;
  }

  const mapped = attachments.map(att => ({
    name: att.contentName,
    resourceName: att.name,
    contentType: att.contentType,
    downloadUrl: att.downloadUri,
    thumbnailUrl: att.thumbnailUri,
    source: att.source
  }));

  return JSON.stringify(mapped);
}

export function updateLocalReactions(existingReactions, emoji, actorName, operation) {
  const reactions = parseJsonArray(existingReactions);
  const idx = reactions.findIndex((r) => r.emoji === emoji);

  if (operation === 'add') {
    if (idx === -1) {
      reactions.push({
        emoji,
        count: 1,
        userNames: actorName ? [actorName] : []
      });
    } else {
      const current = reactions[idx];
      const userNames = Array.isArray(current.userNames) ? [...current.userNames] : [];
      if (actorName && !userNames.includes(actorName)) {
        userNames.push(actorName);
      }
      reactions[idx] = {
        ...current,
        count: (current.count || 0) + 1,
        userNames
      };
    }
  }

  if (operation === 'remove' && idx !== -1) {
    const current = reactions[idx];
    const userNames = Array.isArray(current.userNames) ? current.userNames.filter((name) => name !== actorName) : [];
    const nextCount = Math.max((current.count || 0) - 1, 0);

    if (nextCount === 0) {
      reactions.splice(idx, 1);
    } else {
      reactions[idx] = {
        ...current,
        count: nextCount,
        userNames
      };
    }
  }

  return reactions.length > 0 ? JSON.stringify(reactions) : null;
}

// ── Error classification ─────────────────────────────────────
export function isReauthRequiredError(error) {
  const status = error?.code || error?.response?.status;
  const body = error?.response?.data?.error;
  const reasonText = [
    error?.message,
    body?.message,
    ...(Array.isArray(body?.errors) ? body.errors.map((item) => item?.reason || item?.message) : [])
  ]
    .filter(Boolean)
    .join(' | ')
    .toLowerCase();

  return (
    status === 401 ||
    status === 403 ||
    reasonText.includes('insufficient permission') ||
    reasonText.includes('insufficient authentication scopes') ||
    reasonText.includes('access_token_scope_insufficient')
  );
}

export function isInvalidGrantError(error) {
  const status = error?.code || error?.response?.status;
  const msg = `${error?.message || ''} ${error?.response?.data?.error?.message || ''}`.toLowerCase();
  return status === 401 || msg.includes('invalid_grant');
}

// ── OAuth helpers ────────────────────────────────────────────
export function createOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GOOGLE_CHAT_REDIRECT_URI || process.env.GMAIL_REDIRECT_URI?.replace('/gmail/', '/google-chat/')
  );
}

export function getAuthenticatedClient(credentials) {
  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials(JSON.parse(credentials));
  return oauth2Client;
}

// ── Sender name resolution ───────────────────────────────────
const userNameCache = new Map();

export async function resolveSenderInfo(oauth2Client, senderResourceName) {
  if (!senderResourceName) return { displayName: 'Bilinmeyen Kullanıcı', email: null };

  if (userNameCache.has(senderResourceName)) {
    return userNameCache.get(senderResourceName);
  }

  const userId = senderResourceName.replace('users/', '');
  console.log(`[ResolveSender] Trying to resolve: ${senderResourceName}`);

  // 1. People API people.get
  try {
    const people = google.people({ version: 'v1', auth: oauth2Client });
    const res = await people.people.get({
      resourceName: `people/${userId}`,
      personFields: 'names,emailAddresses'
    });

    const displayName = res.data.names?.[0]?.displayName || null;
    const email = res.data.emailAddresses?.[0]?.value || null;
    console.log(`[ResolveSender] People API success for ${userId}: name=${displayName}, email=${email}`);
    if (displayName || email) {
      const result = {
        displayName: displayName || email || 'Bilinmeyen Kullanıcı',
        email
      };
      userNameCache.set(senderResourceName, result);
      return result;
    }
  } catch (err) {
    console.log(`[ResolveSender] People API failed for ${userId}: ${err.message?.substring(0, 120)}`);
  }

  // 2. People API listDirectoryPeople
  try {
    const people = google.people({ version: 'v1', auth: oauth2Client });
    const res = await people.people.listDirectoryPeople({
      readMask: 'names,emailAddresses',
      sources: ['DIRECTORY_SOURCE_TYPE_DOMAIN_PROFILE'],
      pageSize: 1000
    });

    const directoryPeople = res.data.people || [];
    console.log(`[ResolveSender] Directory API returned ${directoryPeople.length} people`);
    for (const person of directoryPeople) {
      const personResourceName = person.resourceName || '';
      const personId = personResourceName.replace('people/', '');

      const dName = person.names?.[0]?.displayName || null;
      const dEmail = person.emailAddresses?.[0]?.value || null;
      if (dName || dEmail) {
        const entry = {
          displayName: dName || dEmail || 'Bilinmeyen Kullanıcı',
          email: dEmail
        };
        userNameCache.set(`users/${personId}`, entry);
        userNameCache.set(personResourceName, entry);
      }
    }

    if (userNameCache.has(senderResourceName)) {
      console.log(`[ResolveSender] Found ${userId} in directory cache!`);
      return userNameCache.get(senderResourceName);
    } else {
      console.log(`[ResolveSender] User ${userId} NOT found in directory cache`);
    }
  } catch (err) {
    console.log(`[ResolveSender] Directory API failed: ${err.message?.substring(0, 120)}`);
  }

  // 3. Admin Directory API
  try {
    const admin = google.admin({ version: 'directory_v1', auth: oauth2Client });
    const res = await admin.users.get({ userKey: userId });
    const displayName = res.data.name?.fullName || null;
    const email = res.data.primaryEmail || null;
    console.log(`[ResolveSender] Admin API success for ${userId}: name=${displayName}, email=${email}`);
    if (displayName || email) {
      const result = {
        displayName: displayName || email || 'Bilinmeyen Kullanıcı',
        email
      };
      userNameCache.set(senderResourceName, result);
      return result;
    }
  } catch (err) {
    console.log(`[ResolveSender] Admin API failed for ${userId}: ${err.message?.substring(0, 120)}`);
  }

  // Final fallback
  console.log(`[ResolveSender] ALL methods failed for ${userId}, using fallback`);
  const fallback = { displayName: 'Bilinmeyen Kullanıcı', email: null };
  userNameCache.set(senderResourceName, fallback);
  return fallback;
}

export function formatSenderNameFromEmail(email) {
  if (!email || typeof email !== 'string' || !email.includes('@')) return null;

  const localPart = email.split('@')[0];
  if (!localPart) return null;

  return localPart
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatSenderNameFromResource(resourceName) {
  if (!resourceName || typeof resourceName !== 'string') return null;

  if (resourceName.startsWith('users/')) return null;
  if (resourceName.startsWith('spaces/')) return null;

  return resourceName;
}

export function isPlaceholderSenderName(value) {
  if (!value || typeof value !== 'string') return true;

  const normalized = value.trim().toLowerCase();
  return (
    normalized.length === 0 ||
    normalized === 'bilinmeyen kullanıcı' ||
    normalized === 'bilinmeyen kullanici' ||
    normalized === 'unknown user' ||
    normalized === 'unknown' ||
    normalized.startsWith('users/') ||
    normalized.startsWith('spaces/') ||
    /^kullanici\s+\d+$/i.test(value.trim())
  );
}

export function resolveBestSenderName({ senderName, senderEmail, senderResourceName }) {
  const normalizedSenderName = isPlaceholderSenderName(senderName) ? null : senderName.trim();

  return (
    normalizedSenderName ||
    formatSenderNameFromEmail(senderEmail) ||
    formatSenderNameFromResource(senderResourceName) ||
    senderEmail ||
    'Bilinmeyen Kullanıcı'
  );
}

export function sanitizeSpaceDisplayName(displayName, { isDm = false } = {}) {
  const raw = typeof displayName === 'string' ? displayName.trim() : '';
  if (!raw || raw.startsWith('spaces/')) {
    return isDm ? 'Direkt Mesaj' : 'Grup Sohbeti';
  }
  return raw;
}

export async function resolveMessageSender(oauth2Client, message) {
  let senderName = message?.sender?.displayName || null;
  let senderEmail = message?.sender?.email || null;
  const senderResourceName = message?.sender?.name || null;

  if ((!senderName || !senderEmail) && senderResourceName) {
    const resolved = await resolveSenderInfo(oauth2Client, senderResourceName);
    senderName = senderName || resolved.displayName || null;
    senderEmail = senderEmail || resolved.email || null;
  }

  senderName = resolveBestSenderName({
    senderName,
    senderEmail,
    senderResourceName
  });

  return { senderName, senderEmail };
}

// ── Space display name resolution ────────────────────────────
export async function resolveDmSpaceDisplayName({ chat, oauth2Client, spaceName, currentUserEmail }) {
  try {
    const membershipResponse = await chat.spaces.members.list({
      parent: spaceName,
      pageSize: 50
    });

    const memberships = membershipResponse?.data?.memberships || [];
    const normalizedCurrentUserEmail = (currentUserEmail || '').toLowerCase();

    for (const membership of memberships) {
      const member = membership?.member || {};
      const memberResourceName = member?.name || null;

      if (!memberResourceName || memberResourceName === 'users/me') {
        continue;
      }

      const resolved = await resolveSenderInfo(oauth2Client, memberResourceName);
      const resolvedEmail = (resolved?.email || member?.email || '').toLowerCase();

      if (resolvedEmail && normalizedCurrentUserEmail && resolvedEmail === normalizedCurrentUserEmail) {
        continue;
      }

      const candidateName = resolveBestSenderName({
        senderName: member?.displayName || resolved?.displayName || null,
        senderEmail: resolved?.email || member?.email || null,
        senderResourceName: memberResourceName
      });

      if (candidateName && !isPlaceholderSenderName(candidateName)) {
        return candidateName;
      }
    }
  } catch {
    // no-op
  }

  return null;
}

export async function resolveGroupChatDisplayName({ chat, oauth2Client, spaceName, currentUserEmail }) {
  const normalizedCurrentUserEmail = (currentUserEmail || '').toLowerCase();
  
  // Strategy 1: Get sender names from messages
  try {
    const messagesResponse = await chat.spaces.messages.list({
      parent: spaceName,
      pageSize: 20,
      orderBy: 'createTime desc'
    });
    const messages = messagesResponse?.data?.messages || [];
    
    if (messages.length > 0) {
      const senderMap = new Map();
      
      for (const msg of messages) {
        const sender = msg.sender || {};
        const senderName = sender.displayName || null;
        const senderUserId = sender.name || null;
        const senderType = sender.type || null;
        
        if (senderType === 'BOT') continue;
        if (!senderUserId) continue;
        if (senderName && senderName.toLowerCase() === normalizedCurrentUserEmail) continue;
        
        if (senderName && !isPlaceholderSenderName(senderName) && !senderMap.has(senderUserId)) {
          senderMap.set(senderUserId, senderName);
        }
      }
      
      const memberNames = [...senderMap.values()];
      
      console.log(`[GroupChat] Messages approach for ${spaceName}: found ${memberNames.length} unique senders: ${memberNames.join(', ')}`);
      
      if (memberNames.length > 0) {
        const maxNames = 4;
        if (memberNames.length <= maxNames) {
          return memberNames.join(', ');
        }
        return memberNames.slice(0, maxNames).join(', ') + ` +${memberNames.length - maxNames}`;
      }
    }
  } catch (err) {
    console.log(`[GroupChat] Messages approach failed for ${spaceName}: ${err.message?.substring(0, 100)}`);
  }

  // Strategy 2: Resolve from member list via People API (fallback)
  try {
    const membershipResponse = await chat.spaces.members.list({
      parent: spaceName,
      pageSize: 50
    });

    const memberships = membershipResponse?.data?.memberships || [];
    const memberNames = [];

    for (const membership of memberships) {
      const member = membership?.member || {};
      const memberResourceName = member?.name || null;
      const memberType = member?.type || membership?.memberType || null;

      if (memberType === 'BOT') continue;
      if (!memberResourceName || memberResourceName === 'users/me') continue;

      let memberDisplayName = member?.displayName || null;
      let memberEmail = member?.email || null;

      if (!memberDisplayName && !memberEmail) {
        try {
          const resolved = await resolveSenderInfo(oauth2Client, memberResourceName);
          memberDisplayName = resolved?.displayName || null;
          memberEmail = resolved?.email || null;
        } catch {
          // continue
        }
      }

      const resolvedEmail = (memberEmail || '').toLowerCase();
      if (resolvedEmail && normalizedCurrentUserEmail && resolvedEmail === normalizedCurrentUserEmail) {
        continue;
      }

      let finalName = null;
      if (memberDisplayName && !isPlaceholderSenderName(memberDisplayName)) {
        finalName = memberDisplayName;
      } else if (memberEmail) {
        finalName = formatSenderNameFromEmail(memberEmail) || memberEmail;
      }

      if (finalName) {
        memberNames.push(finalName);
      }
    }

    if (memberNames.length > 0) {
      const maxNames = 4;
      if (memberNames.length <= maxNames) {
        return memberNames.join(', ');
      }
      return memberNames.slice(0, maxNames).join(', ') + ` +${memberNames.length - maxNames}`;
    }
  } catch (err) {
    console.log(`[GroupChat] Members approach failed for ${spaceName}: ${err.message?.substring(0, 100)}`);
  }

  return null;
}

// ── Backfill & derive helpers ────────────────────────────────
export async function backfillUnknownSenderNamesForSpace({ spaceId, user, chat, oauth2Client, maxRows = 200 }) {
  const staleMessages = await prisma.chatMessage.findMany({
    where: {
      spaceId,
      OR: [
        { senderName: null },
        { senderName: '' },
        { senderName: 'Bilinmeyen Kullanıcı' },
        { senderName: 'Bilinmeyen Kullanici' },
        { senderName: { startsWith: 'Kullanici ' } },
        { senderName: { startsWith: 'users/' } },
        { senderName: { startsWith: 'spaces/' } }
      ]
    },
    select: {
      id: true,
      messageId: true,
      senderName: true,
      senderEmail: true
    },
    orderBy: { createTime: 'desc' },
    take: maxRows
  });

  for (const staleMessage of staleMessages) {
    try {
      const remote = await chat.spaces.messages.get({ name: staleMessage.messageId });
      const { senderName, senderEmail } = await resolveMessageSender(oauth2Client, remote.data);

      await prisma.chatMessage.update({
        where: { id: staleMessage.id },
        data: {
          senderName,
          senderEmail,
          isSentByMe: !!(
            senderEmail &&
            user.email &&
            senderEmail.toLowerCase() === user.email.toLowerCase()
          )
        }
      });
    } catch {
      const fallbackName = resolveBestSenderName({
        senderName: staleMessage.senderName,
        senderEmail: staleMessage.senderEmail,
        senderResourceName: null
      });

      if (fallbackName !== staleMessage.senderName) {
        await prisma.chatMessage.update({
          where: { id: staleMessage.id },
          data: { senderName: fallbackName }
        });
      }
    }
  }
}

export async function deriveSpaceNameFromStoredMessages({ spaceDbId, user }) {
  const recentMessages = await prisma.chatMessage.findMany({
    where: { spaceId: spaceDbId },
    select: {
      senderName: true,
      senderEmail: true,
      createTime: true
    },
    orderBy: { createTime: 'desc' },
    take: 60
  });

  const meTokens = new Set([
    (user?.email || '').toLowerCase(),
    (user?.username || '').toLowerCase(),
    (user?.fullName || '').toLowerCase()
  ].filter(Boolean));

  const picked = [];
  const seen = new Set();

  for (const message of recentMessages) {
    const candidate = resolveBestSenderName({
      senderName: message.senderName,
      senderEmail: message.senderEmail,
      senderResourceName: null
    });

    if (!candidate || isPlaceholderSenderName(candidate)) continue;

    const candidateKey = candidate.trim().toLowerCase();
    if (!candidateKey || meTokens.has(candidateKey) || seen.has(candidateKey)) continue;

    seen.add(candidateKey);
    picked.push(candidate.trim());
    if (picked.length >= 2) break;
  }

  return picked.length > 0 ? picked.join(' / ') : null;
}

// ── Background sync operations ───────────────────────────────
export async function syncSpacesInBackground(userId) {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user?.chatCredentials) return;

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);
    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    const response = await chat.spaces.list({ pageSize: 100 });
    const spaces = response.data.spaces || [];

    for (const space of spaces) {
      const spaceType = space.type === 'DM' ? 'DM' : (space.spaceType === 'SPACE' ? 'ROOM' : 'GROUP_CHAT');
      const initialDisplayName = space.displayName || (spaceType === 'DM' ? 'Direkt Mesaj' : null);

      let resolvedDisplayName = initialDisplayName;

      if (!resolvedDisplayName && spaceType !== 'DM') {
        try {
          const detail = await chat.spaces.get({ name: space.name });
          if (detail.data?.displayName) {
            resolvedDisplayName = detail.data.displayName;
          }
        } catch {
          // no-op
        }
      }

      if (spaceType === 'DM' && (!resolvedDisplayName || resolvedDisplayName.startsWith('spaces/'))) {
        const dmName = await resolveDmSpaceDisplayName({
          chat,
          oauth2Client,
          spaceName: space.name,
          currentUserEmail: user.email
        });
        if (dmName) {
          resolvedDisplayName = dmName;
        }
      }

      if ((spaceType === 'GROUP_CHAT' || spaceType === 'ROOM') && (!resolvedDisplayName || resolvedDisplayName.startsWith('spaces/'))) {
        const groupName = await resolveGroupChatDisplayName({
          chat,
          oauth2Client,
          spaceName: space.name,
          currentUserEmail: user.email
        });
        if (groupName) {
          resolvedDisplayName = groupName;
        }
      }

      const displayNameToStore = sanitizeSpaceDisplayName(
        resolvedDisplayName || (spaceType === 'DM' ? 'Direkt Mesaj' : space.name),
        { isDm: spaceType === 'DM' }
      );

      await prisma.chatSpace.upsert({
        where: {
          userId_spaceId: { userId, spaceId: space.name }
        },
        update: {
          displayName: displayNameToStore,
          spaceType,
          isActive: true
        },
        create: {
          userId,
          spaceId: space.name,
          displayName: displayNameToStore,
          spaceType
        }
      });
    }

    // Derive names for spaces still showing "Grup Sohbeti" or "spaces/" prefix
    const genericSpaces = await prisma.chatSpace.findMany({
      where: {
        userId,
        isActive: true,
        spaceType: { not: 'DM' },
        OR: [
          { displayName: 'Grup Sohbeti' },
          { displayName: { startsWith: 'spaces/' } },
          { displayName: null },
          { displayName: '' }
        ]
      }
    });

    for (const space of genericSpaces) {
      const derived = await deriveSpaceNameFromStoredMessages({ spaceDbId: space.id, user });
      if (derived) {
        await prisma.chatSpace.update({
          where: { id: space.id },
          data: { displayName: derived }
        });
      }
    }
  } catch (error) {
    console.error('Background space sync error:', error.message);
    if (isInvalidGrantError(error)) {
      await prisma.user.update({
        where: { id: userId },
        data: { chatCredentials: null, chatConnectedAt: null }
      });
    }
  }
}

export async function syncSpaceMessages(space, user, oauth2Client) {
  try {
    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    const response = await chat.spaces.messages.list({
      parent: space.spaceId,
      pageSize: 25,
      orderBy: 'createTime desc'
    });

    const remoteMessages = response.data.messages || [];

    for (const msg of remoteMessages) {
      if (!msg.text && (!msg.attachment || msg.attachment.length === 0)) continue;

      const { senderName, senderEmail } = await resolveMessageSender(oauth2Client, msg);

      await prisma.chatMessage.upsert({
        where: {
          spaceId_messageId: { spaceId: space.id, messageId: msg.name }
        },
        update: {
          text: msg.text || '',
          senderName,
          senderEmail,
          threadId: msg.thread?.name || null,
          reactions: toReactionStorage(msg.emojiReactionSummaries),
          attachments: toAttachmentStorage(msg.attachment),
          isSentByMe: !!(
            senderEmail &&
            user.email &&
            senderEmail.toLowerCase() === user.email.toLowerCase()
          )
        },
        create: {
          spaceId: space.id,
          messageId: msg.name,
          senderName,
          senderEmail,
          text: msg.text || '',
          createTime: msg.createTime ? new Date(msg.createTime) : new Date(),
          threadId: msg.thread?.name || null,
          reactions: toReactionStorage(msg.emojiReactionSummaries),
          attachments: toAttachmentStorage(msg.attachment),
          isSentByMe: !!(
            senderEmail &&
            user.email &&
            senderEmail.toLowerCase() === user.email.toLowerCase()
          )
        }
      });
    }

    await backfillUnknownSenderNamesForSpace({
      spaceId: space.id,
      user,
      chat,
      oauth2Client,
      maxRows: 200
    });

    // Update lastMessage fields from the most recent message in this space
    const latestMessage = await prisma.chatMessage.findFirst({
      where: { spaceId: space.id },
      orderBy: { createTime: 'desc' },
      select: { createTime: true, text: true, senderName: true }
    });

    const lastMessageData = { lastFetchedAt: new Date() };
    if (latestMessage) {
      lastMessageData.lastMessageAt = latestMessage.createTime;
      lastMessageData.lastMessageText = (latestMessage.text || '').substring(0, 200);
      lastMessageData.lastMessageSender = latestMessage.senderName;
    }

    await prisma.chatSpace.update({
      where: { id: space.id },
      data: lastMessageData
    });
  } catch (error) {
    console.error(`Sync error for space ${space.spaceId}:`, error.message);
    if (isInvalidGrantError(error)) {
      await prisma.user.update({
        where: { id: user.id },
        data: { chatCredentials: null, chatConnectedAt: null }
      });
    }
  }
}
