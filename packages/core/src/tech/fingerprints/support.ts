import { cookiePrefix, host } from '../signals';
import type { Fingerprint } from '../types';

export const SUPPORT: readonly Fingerprint[] = [
  {
    id: 'intercom',
    name: 'Intercom',
    category: 'support',
    what: 'Chat with the support team',
    signals: [
      host('intercom.io'),
      host('intercomcdn.com'),
      host('intercomassets.com'),
      cookiePrefix('intercom-id-'),
      cookiePrefix('intercom-session-'),
    ],
  },
  {
    id: 'zendesk',
    name: 'Zendesk',
    category: 'support',
    what: 'Help desk and support chat',
    signals: [host('zendesk.com'), host('zdassets.com'), host('zopim.com')],
  },
  {
    id: 'drift',
    name: 'Drift',
    category: 'support',
    what: 'Sales and support chat',
    signals: [host('drift.com'), host('driftt.com')],
  },
  {
    id: 'crisp',
    name: 'Crisp',
    category: 'support',
    what: 'Support chat',
    signals: [host('crisp.chat')],
  },
  {
    id: 'tawk',
    name: 'tawk.to',
    category: 'support',
    what: 'Support chat',
    signals: [host('tawk.to')],
  },
  {
    id: 'freshchat',
    name: 'Freshchat',
    category: 'support',
    what: 'Support chat',
    signals: [host('freshchat.com')],
  },
  {
    id: 'livechat',
    name: 'LiveChat',
    category: 'support',
    what: 'Support chat',
    signals: [host('livechatinc.com')],
  },
];
