import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

export async function loader({ request }: LoaderFunctionArgs) {
  try {
    // Authenticate merchant and get Admin API client
    const { admin } = await authenticate.admin(request);

    if (!admin) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Admin API session not found. Merchant is not authenticated.",
          products: []
        }),
        {
          status: 401,
          headers: { "Content-Type": "application/json" },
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

    data.data?.orders?.edges?.forEach((order: any) => {
      order.node.lineItems.edges.forEach((item: any) => {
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
        timeRange: "24 hours",
        generatedAt: now.toISOString()
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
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
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}
