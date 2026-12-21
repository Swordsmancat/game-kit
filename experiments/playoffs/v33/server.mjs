import { serve } from '../host.mjs';
import { assets, buildId, context } from './catalog.mjs';
import { begin, accept, present } from './session.mjs';

serve({ assets, buildId, port: 4201, cookie: 'ArcadeV33', maxPayload: 96 * 1024,
  begin: source => begin(context, buildId, source),
  accept: (session, command) => accept(session, command, context),
  present: session => present(session, context),
});
