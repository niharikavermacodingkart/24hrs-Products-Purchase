import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

export async function loader({ request }: LoaderFunctionArgs) {
  try {
    const url = new URL(request.url);
    const shop = url.searchParams.get("shop");

    if (!shop) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Shop parameter is required",
          products: []
        }),
        {
          status: 400,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*"
          }
        }
      );
    }

    const { admin } = await authenticate.public.appProxy(request);
if (!admin) {
  return new Response(
    JSON.stringify({
      success: false,
      error: "Admin API session not available. App proxy request invalid.",
      products: []
    }),
    {
      status: 401,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*"
      }
    }
  );
}
    const now = new Date();
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const ordersQuery = `
      query getRecentOrders {
        orders(first: 250, query: "created_at:>='${twentyFourHoursAgo.toISOString()}'") {
          edges {
            node {
              id
              lineItems(first: 100) {
                edges {
                  node {
                    quantity
                    product {
                      id
                      title
                      description
                      featuredImage { url altText }
                      priceRange { minVariantPrice { amount currencyCode } }
                      handle
                      vendor
                      tags
                    }
                    variant {
                      title
                      price
                      image { url altText }
                    }
                  }
                }
              }
            }
          }
        }
      }
    `;

    const response = await admin.graphql(ordersQuery);
    const data = await response.json();

    const productsMap = new Map();

    data.data?.orders?.edges?.forEach((order: { node: { lineItems: { edges: any[]; }; }; }) => {
      order.node.lineItems.edges.forEach((item: { node: { product: any; variant: any; quantity: any; }; }) => {
        const p = item.node.product;
        const v = item.node.variant;

        if (!p) return;

        const pid = p.id.split("/").pop();

        if (!productsMap.has(pid)) {
          productsMap.set(pid, {
            id: pid,
            title: p.title,
            description: p.description || "",
            image: p.featuredImage?.url || v?.image?.url || "",
            imageAlt: p.featuredImage?.altText || v?.image?.altText || "",
            handle: p.handle,
            url: `/products/${p.handle}`,
            vendor: p.vendor,
            tags: p.tags,
            price: v?.price || p.priceRange.minVariantPrice.amount,
            currencyCode: p.priceRange.minVariantPrice.currencyCode,
            soldCount: item.node.quantity,
          });
        } else {
          const existing = productsMap.get(pid);
          existing.soldCount += item.node.quantity;
        }
      });
    });

    const products = Array.from(productsMap.values()).sort(
      (a, b) => b.soldCount - a.soldCount
    );

    return new Response(
      JSON.stringify({
        success: true,
        products,
        total: products.length,
        shop,
        timeRange: "24 hours",
        generatedAt: now.toISOString()
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*"
        }
      }
    );

  } catch (error: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message,
        products: []
      }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*"
        }
      }
    );
  }
}
