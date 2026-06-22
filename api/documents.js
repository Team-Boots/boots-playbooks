import { handleDocumentRequest } from './document-service.js';

export default async function handler(request, response) {
  return handleDocumentRequest(request, response);
}
