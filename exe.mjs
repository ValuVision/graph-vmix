// Ikona i opis programu w pliku .exe
import * as R from 'resedit'; import { readFileSync, writeFileSync } from 'fs';
const [, , we, wy] = process.argv, exe = R.NtExecutable.from(readFileSync(we)), res = R.NtExecutableResource.from(exe);
R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1045, R.Data.IconFile.from(readFileSync('ikona.ico')).icons.map((i) => i.data));
const v = R.Resource.VersionInfo.createEmpty(); v.setFileVersion(1, 8, 1, 0, 1045); v.setProductVersion(1, 8, 1, 0, 1045);
v.setStringValues({ lang: 1045, codepage: 1200 }, { FileDescription: 'Grafika vMix', ProductName: 'Grafika vMix', CompanyName: 'ValuVision', OriginalFilename: 'Grafika vMix.exe', InternalName: 'grafika-vmix', LegalCopyright: 'ValuVision' }); v.outputToResourceEntries(res.entries);
res.outputResource(exe); writeFileSync(wy, Buffer.from(exe.generate()));
