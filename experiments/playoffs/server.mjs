import { assets, briefs, buildId, catalog, protocol, slots } from './catalog.mjs';
import { accept, begin, present } from './session.mjs';
import { serve } from './host.mjs';

const v32 = protocol.edition === 'v32';
serve({
  assets, buildId,
  port: v32 ? 4197 : protocol.version === 2 ? 4187 : 4177,
  cookie: v32 ? 'PairV32' : protocol.version === 2 ? 'PairV31' : 'Pair',
  begin: source => begin(briefs, slots, buildId, source, protocol.version),
  accept: (session, command) => accept(session, command, catalog),
  present: session => present(session, catalog, briefs),
});
