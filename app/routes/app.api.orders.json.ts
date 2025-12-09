// C:\Niharika\recent-product\app\routes\api.orders.json.ts
import { authenticate } from "../shopify.server";
import type { LoaderFunctionArgs } from "react-router";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  console.log('🛠️ API Route hit!');
  console.log('🛠️ Request URL:', request.url);
  
  try {
    const { admin } = await authenticate.admin(request);
    
    const ordersResponse = await admin.graphql(`
      query {
        orders(first: 20, query: "status:any", sortKey: CREATED_AT, reverse: true) {
          edges {
            node {
              id
              name
              lineItems(first: 20) {
                edges {
                  node {
                    quantity
                    title
                    variant {
                      product {
                        id
                        title
                        handle
                        featuredImage {
                          url
                          altText
                        }
                        priceRange {
                          minVariantPrice {
                            amount
                            currencyCode
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    `);

    const jsonData = await ordersResponse.json();
    console.log('🛠️ GraphQL response:', jsonData);
    
    const orders = jsonData.data?.orders?.edges || [];
    const products: any[] = [];
    const productIds = new Set();
    
    orders.forEach((order: any) => {
      order.node.lineItems.edges.forEach((item: any) => {
        if (item.node.variant?.product && !productIds.has(item.node.variant.product.id)) {
          productIds.add(item.node.variant.product.id);
          products.push({
            node: item.node.variant.product
          });
        }
      });
    });
    
    const responseData = {
      success: true,
      products: products.slice(0, 12),
      timestamp: new Date().toISOString(),
      count: products.length
    };
    
    // ✅ Add CORS headers for App Proxy
    return new Response(JSON.stringify(responseData), {
      headers: { 
        "Content-Type": "application/json",
        "Cache-Control": "no-cache, max-age=300",
        "Access-Control-Allow-Origin": "*", // Allow all origins for proxy
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization"
      }
    });
    
  } catch (error: any) {
    console.error('❌ API Error:', error);
    
    return new Response(JSON.stringify({
      success: false,
      error: error.message,
      products: []
    }), {
      status: 500,
      headers: { 
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*"
      }
    });
  }
};

// ✅ Handle OPTIONS requests for CORS
export async function action({ request }: LoaderFunctionArgs) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization"
      }
    });
  }
  return new Response(null, { status: 405 });
}