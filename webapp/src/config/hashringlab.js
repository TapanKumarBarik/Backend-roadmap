// The Consistent Hashing Lab (webapp/tools/consistent-hashing/index.html, script in webapp/src/tools/hashring.js,
// arithmetic in webapp/src/lib/netlab/hashring.js): every parameter, string, and diagnostic advice.

export const HASHRINGLAB = {
  model: {
    ringSize: 4294967296, // 2^32 hash space (32-bit integer ring)
    defaultVnodes: 5,
    minVnodes: 1,
    maxVnodes: 30
  },

  defaultNodes: [
    { id: 'node-a', label: 'Node A', color: '#6a2cf0' },
    { id: 'node-b', label: 'Node B', color: '#059669' },
    { id: 'node-c', label: 'Node C', color: '#e9a053' }
  ],

  availableNodes: [
    { id: 'node-a', label: 'Node A', color: '#6a2cf0' },
    { id: 'node-b', label: 'Node B', color: '#059669' },
    { id: 'node-c', label: 'Node C', color: '#e9a053' },
    { id: 'node-d', label: 'Node D', color: '#2563eb' },
    { id: 'node-e', label: 'Node E', color: '#db2777' },
    { id: 'node-f', label: 'Node F', color: '#d97706' }
  ],

  sampleKeyPool: [
    'user:1001', 'user:1002', 'user:1003', 'user:1004', 'user:1005',
    'session:tok_alpha', 'session:tok_beta', 'session:tok_gamma', 'session:tok_delta',
    'cart:buyer_99', 'cart:buyer_102', 'cart:buyer_305',
    'cache:home_feed', 'cache:product_442', 'cache:product_883', 'cache:leaderboard',
    'order:ord_201', 'order:ord_202', 'order:ord_203', 'order:ord_204',
    'image:hero.png', 'image:avatar_7.jpg', 'image:logo.svg', 'image:thumb_99.webp'
  ],

  presets: [
    {
      id: 'few-vnodes',
      label: '1 token per server',
      desc: 'Single point on the ring per node. Demonstrates severe imbalance and load skew caused by uneven ring partitioning.',
      vnodes: 1,
      nodes: ['node-a', 'node-b', 'node-c']
    },
    {
      id: 'balanced',
      label: '15 tokens per server',
      desc: 'Observe the key counts on four servers with 15 tokens each.',
      vnodes: 15,
      nodes: ['node-a', 'node-b', 'node-c', 'node-d']
    },
    {
      id: 'cluster-5',
      label: '5-Node Cluster',
      desc: 'Larger distributed cache cluster demonstrating minimal key remapping during scaling.',
      vnodes: 10,
      nodes: ['node-a', 'node-b', 'node-c', 'node-d', 'node-e']
    }
  ],

  params: {
    vnodes: 'v',
    nodes: 'n'
  },

  ui: {
    title: 'Consistent hashing simulator',
    lead: 'Compare how many sample keys move when you change servers or virtual nodes.',
    nodesLabel: 'Active Physical Nodes',
    vnodesSliderLabel: 'Virtual nodes per physical node',
    addNodeBtn: 'Add Node',
    removeNodeBtn: 'Remove Node',
    resetKeysBtn: 'Regenerate Sample Keys',
    vnodesUnit: (n) => `${n} vnodes/node`,
    keysUnit: (n) => `${n} keys`,
    chartAria: 'Circular representation of consistent hash ring',
    legendVnodes: 'Virtual node tokens',
    legendKeys: 'Keys mapped to successor node',
    stats: {
      totalKeys: 'Total keys tracked',
      activeNodes: 'Physical nodes',
      totalTokens: 'Virtual tokens on ring',
      imbalanceScore: 'Load standard deviation',
      keysMigrated: 'Keys moved on change'
    },
    tableHeaders: {
      node: 'Node',
      tokens: 'Tokens',
      keys: 'Assigned keys',
      share: 'Key share'
    }
  },

  advice: {
    hotspotWarning: (maxPct, avgPct) =>
      `One server owns ${maxPct}% of the sample keys. An equal split would be about ${avgPct}%. Try more tokens and compare the counts.`,
    balancedSuccess: (stdDev) =>
      `The standard deviation is ${stdDev} keys. Equal key counts can still produce uneven traffic if one key is popular.`,
    migrationEfficiency: ({ moved, total, movedPct, moduloMoved, naivePct }) =>
      `Hash ring moved ${moved} of ${total} keys (${movedPct}%). Modulo routing moved ${moduloMoved} of the same ${total} keys (${naivePct}%).`
  }
};
