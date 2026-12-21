import { serve } from '../../host.mjs';
import { assets, buildId, catalog } from './catalog.mjs';
import { accept, begin, present } from './session.mjs';

serve({ assets, buildId, port: 4199, cookie: 'CoursesV32',
  begin: source => begin(catalog, buildId, source),
  accept: (session, command) => accept(session, command, catalog),
  present: session => present(session, catalog),
});
