import { P3A, P3A_TRPC, p3aReplies } from '../../fixtures';
import { repliesSuite } from '../../support/replies-suite';

repliesSuite({
    id: '1point3acres', listing: `${P3A}/home/forum/146`, single: '1002', none: '1007',
    several: { thread: '1001', replies: p3aReplies.filter(reply => reply.tid === 1001).map(reply => ({ text: reply.text, url: `${P3A}/home/post/${reply.pid}` })) },
    requests: { account: `${P3A_TRPC}/trpc/user.me`, list: `${P3A_TRPC}/trpc/threadList.getUserPosts` },
    signedOut: { status: 200, body: JSON.stringify({ result: { data: { json: null } } }) },
});
