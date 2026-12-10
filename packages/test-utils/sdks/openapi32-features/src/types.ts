import type { FromSchema } from '@readme/api-core/types';
import type * as schemas from './schemas.js';

export type CopyFileMetadataParam = FromSchema<typeof schemas.CopyFile.metadata>;
export type Document = FromSchema<typeof schemas.Document>;
export type Event = FromSchema<typeof schemas.Event>;
export type File = FromSchema<typeof schemas.File>;
export type GetFileMetadataParam = FromSchema<typeof schemas.GetFile.metadata>;
export type LockFileMetadataParam = FromSchema<typeof schemas.LockFile.metadata>;
export type QueryDocumentsBodyParam = FromSchema<typeof schemas.QueryDocuments.body>;
export type QueryDocumentsResponse200 = FromSchema<typeof schemas.QueryDocuments.response['200']>;
export type SearchDocumentsMetadataParam = FromSchema<typeof schemas.SearchDocuments.metadata>;
export type SearchDocumentsResponse200 = FromSchema<typeof schemas.SearchDocuments.response['200']>;
export type StreamEventsResponse200 = FromSchema<typeof schemas.StreamEvents.response['200']>;
export type UploadEventsBodyParam = FromSchema<typeof schemas.UploadEvents.body>;
