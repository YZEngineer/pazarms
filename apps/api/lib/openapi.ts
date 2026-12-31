const text = (maxLength: number, more = {}) => ({ type: ['string', 'null'], maxLength, ...more });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const ok = (schema: object, description = 'OK') => ({ description, content: { 'application/json': { schema } } });
const pageOf = (name: string) => ok({ type: 'object', properties: { items: { type: 'array', items: ref(name) }, total: { type: 'integer' }, pageNumber: { type: 'integer' }, pageSize: { type: 'integer' } } });
const body = (name: string) => ({ required: true, content: { 'application/json': { schema: ref(name) } } });
const query = (name: string, schema: object, description: string) => ({ name, in: 'query', schema, description });
const id = (name: string, description: string) => ({ name, in: 'path', required: true, schema: { type: 'string', maxLength: 100 }, description });
const STORE_ID = id('storeId', 'The store’s id in your program'), PRODUCT_ID = id('productId', 'The product’s id in your program');
const FAIL = { 400: ok(ref('Problem'), 'Something in the request is wrong'), 401: ok(ref('Problem'), 'No key, or a stopped key') };
const WRITE = { ...FAIL, 403: ok(ref('Problem'), 'The key can only read') }, MISSING = { 404: ok(ref('Problem'), 'Not found') };
const PAGING = [query('page', { type: 'integer', minimum: 1, default: 1 }, 'Page number'), query('size', { type: 'integer', minimum: 1, maximum: 200, default: 100 }, 'Items per page')];
const FILTERS = [query('source', { type: 'string' }, 'Only stores from this app; "simple" and "pazar" are Bulut’s own store apps'), query('status', { enum: ['Pending', 'Active', 'Inactive'] }, 'Store approval. Only Active stores are on the public site'),
  query('updatedSince', { type: 'string', format: 'date-time' }, 'Only what changed since then. Deleted items are not reported, so read everything now and then'), ...PAGING];

const storeFields = { name: { type: 'string', maxLength: 120 }, city: { type: 'string', maxLength: 80 }, description: text(2000), phone: text(30), address: text(300),
  latitude: { type: ['number', 'null'], minimum: -90, maximum: 90 }, longitude: { type: ['number', 'null'], minimum: -180, maximum: 180 }, logoUrl: text(500, { description: 'https address' }) };
const productFields = { name: { type: 'string', maxLength: 200 }, description: text(4000), price: { type: ['number', 'null'], minimum: 0, description: 'Turkish lira. Null: the site says "ask for the price"' },
  isAvailable: { type: 'boolean', default: true }, imageUrls: { type: 'array', maxItems: 8, items: { type: 'string' }, description: 'https addresses, main image first' }, categoryIds: { type: 'array', items: { type: 'integer' }, description: 'From GET /categories; unknown ones are left out' } };
const dates = { createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } };

export const openapi = {
  openapi: '3.1.0',
  info: { title: 'Bulut API', version: '1', description: 'Read the catalog, or send stores and products from another program (inventory, ERP). Each program uses its own key from the admin panel. A key that can write only changes the stores of its own app, and new stores wait for approval unless the admin made it automatic. Quantities and costs are never stored.' },
  servers: [{ url: '/api/v1' }],
  security: [{ key: [] }],
  paths: {
    '/categories': { get: { summary: 'All categories', responses: { 200: ok({ type: 'array', items: ref('Category') }), 401: FAIL[401] } } },
    '/stores': { get: { summary: 'Stores', parameters: FILTERS, responses: { 200: pageOf('Store'), ...FAIL } } },
    '/products': { get: { summary: 'Products', parameters: [query('store', { type: 'string' }, 'The store’s slug'), ...FILTERS], responses: { 200: pageOf('Product'), ...FAIL } } },
    '/stores/{storeId}': {
      put: { summary: 'Add or update a store', parameters: [STORE_ID], requestBody: body('StoreInput'), responses: { 200: ok(ref('Store')), ...WRITE } },
      delete: { summary: 'Delete a store and its products', parameters: [STORE_ID], responses: { 204: { description: 'Deleted' }, ...WRITE, ...MISSING } },
    },
    '/stores/{storeId}/products': { put: { summary: 'Add or update up to 500 products', parameters: [STORE_ID], responses: { 200: ok(ref('Saved')), ...WRITE, ...MISSING },
      requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['products'], properties: { products: { type: 'array', minItems: 1, maxItems: 500, items: { allOf: [{ type: 'object', required: ['id'], properties: { id: { type: 'string', maxLength: 100, description: 'The product’s id in your program' } } }, ref('ProductInput')] } } } } } } } } },
    '/stores/{storeId}/products/{productId}': {
      put: { summary: 'Add or update one product', parameters: [STORE_ID, PRODUCT_ID], requestBody: body('ProductInput'), responses: { 200: ok(ref('Saved')), ...WRITE, ...MISSING } },
      delete: { summary: 'Delete a product', parameters: [STORE_ID, PRODUCT_ID], responses: { 204: { description: 'Deleted' }, ...WRITE, ...MISSING } },
    },
  },
  components: {
    securitySchemes: { key: { type: 'http', scheme: 'bearer' } },
    schemas: {
      Category: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' }, nameTr: { type: ['string', 'null'] }, slug: { type: 'string' }, sortOrder: { type: 'integer' } } },
      StoreInput: { type: 'object', required: ['name', 'city'], properties: storeFields },
      ProductInput: { type: 'object', required: ['name'], description: 'Replaces the whole product: a field left out becomes empty', properties: productFields },
      Store: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, source: { type: 'string' }, sourceStoreId: { type: 'string' }, slug: { type: 'string' }, status: { enum: ['Pending', 'Active', 'Inactive'] }, ...storeFields, ...dates } },
      Product: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, sourceProductId: { type: 'string' }, ...productFields, storeId: { type: 'string', format: 'uuid' }, source: { type: 'string' }, sourceStoreId: { type: 'string' }, storeSlug: { type: 'string' }, storeStatus: { type: 'string' }, ...dates } },
      Saved: { type: 'object', properties: { saved: { type: 'integer' } } },
      Problem: { type: 'object', properties: { status: { type: 'integer' }, detail: { type: 'string' }, errors: { type: 'object', additionalProperties: { type: 'array', items: { type: 'string' } } } } },
    },
  },
};
