// app/routes/app.storefront.orders.json.ts
import type { LoaderFunctionArgs } from "react-router";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  console.log('🔥 Storefront Route Hit!');
  console.log('🔥 Request URL:', request.url);
  
  try {
    // Parse query parameters
    const url = new URL(request.url);
    const shop = url.searchParams.get('shop');
    
    console.log('🔥 Shop from query:', shop);
    
    if (!shop) {
      return new Response(JSON.stringify({
        success: false,
        error: 'Missing shop parameter',
        products: []
      }), {
        status: 400,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        }
      });
    }

    // Validate shop domain
    if (!shop.includes('.myshopify.com')) {
      return new Response(JSON.stringify({
        success: false,
        error: 'Invalid shop domain',
        products: []
      }), {
        status: 403,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        }
      });
    }

    // Import session storage
    const { sessionStorage } = await import("../shopify.server");
    
    console.log('🔥 Looking up sessions for shop:', shop);
    
    // Find active session for this shop
    const sessions = await sessionStorage.findSessionsByShop(shop);
    
    if (!sessions || sessions.length === 0) {
      console.error('❌ No session found for shop:', shop);
      return new Response(JSON.stringify({
        success: false,
        error: 'Shop not authenticated. Please install the app first.',
        products: [],
        debug: {
          shop,
          message: 'No active session found in database'
        }
      }), {
        status: 401,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        }
      });
    }
    
    // Get the most recent session
    const session = sessions[0];
    
    console.log('✅ Found session for shop');
    
    if (!session.accessToken) {
      return new Response(JSON.stringify({
        success: false,
        error: 'No access token available',
        products: []
      }), {
        status: 401,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        }
      });
    }

    // Make GraphQL request to Shopify
    const graphqlUrl = `https://${shop}/admin/api/2024-10/graphql.json`;
    
    console.log('🔥 Fetching orders from Shopify...');
    const sevenDaysAgo = new Date();
sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
const isoSevenDaysAgo = sevenDaysAgo.toISOString();

    const ordersResponse = await fetch(graphqlUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': session.accessToken,
      },
      body: JSON.stringify({
        query: `
          query {
            orders(first: 100,query: " created_at:>=${isoSevenDaysAgo} -status:cancelled", sortKey: CREATED_AT, reverse: true) {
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
        `
      })
    });

    if (!ordersResponse.ok) {
      const errorText = await ordersResponse.text();
      console.error('❌ GraphQL Error:', errorText);
      throw new Error(`Failed to fetch orders: ${ordersResponse.status}`);
    }

    const jsonData = await ordersResponse.json();
    
    if (jsonData.errors) {
      console.error('❌ GraphQL Errors:', jsonData.errors);
      throw new Error('GraphQL query returned errors');
    }
    
    const orders = jsonData.data?.orders?.edges || [];
    console.log('✅ Found orders:', orders.length);
    
    // Extract unique products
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
    
    console.log('✅ Extracted unique products:', products.length);
    
    const responseData = {
      success: true,
      products: products.slice(0, 12),
      timestamp: new Date().toISOString(),
      count: products.length
    };
    
    return new Response(JSON.stringify(responseData), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        // "Cache-Control": "public, max-age=300",
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
         "Pragma": "no-cache",
    "Expires": "0",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      }
    });
    
  } catch (error: any) {
    console.error('❌ Storefront API Error:', error);
    console.error('❌ Error stack:', error.stack);
    
    return new Response(JSON.stringify({
      success: false,
      error: error.message,
      products: [],
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    }), {
      status: 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      }
    });
  }
};

// Handle OPTIONS for CORS
export const action = async ({ request }: LoaderFunctionArgs) => {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      }
    });
  }
  
  return new Response(JSON.stringify({ 
    error: "Method not allowed" 
  }), { 
    status: 405,
    headers: {
      "Content-Type": "application/json"
    }
  });
};