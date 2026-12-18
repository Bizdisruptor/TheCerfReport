import {createHash} from 'node:crypto';
export const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const revision=a=>hash([a.url,a.title,a.language,a.publication||a.source,a.via,a.story??a.context]);
