import { authenticate } from "../shopify.server";
import type {
  LoaderFunctionArgs,
} from "react-router";
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  
  // 1. Fetch orders
  const ordersResponse = await admin.graphql(
    `#graphql
    query {
      orders(first: 10) {
        edges {
          node {
            id
            name
            lineItems(first: 20) {
              edges {
                node {
                  id
                  title
                  quantity
                  variant {
                    id
                    product {
                      id
                      title
                    }
                  }
                }
              }
            }
          }
        }
      }
    }`
  );
  
  const ordersData = await ordersResponse.json();
  const orders = ordersData.data.orders.edges;
  
  // 2. Extract all unique product IDs
  // const productIds: Iterable<any> | null | undefined = [];
  const productIds: any[] = [];
  orders.forEach((order: { node: { lineItems: { edges: any[]; }; }; }) => {
    order.node.lineItems.edges.forEach((item: { node: { variant: { product: { id: any; }; }; }; }) => {
      if (item.node.variant?.product?.id) {
        productIds.push(item.node.variant.product.id);
      }
    });
  });
  
  // Remove duplicates
  const uniqueProductIds = [...new Set(productIds)];
  
  // 3. Fetch complete product details
 interface Product {
  id: string | number;
  title: string;
  handle: string;
  featuredImage: {
    url: string;
    altText: string;
  };
  priceRange: {
    minVariantPrice: {
      amount: number;
      currencyCode: string;
    };
  };
  totalInventory: number;
  vendor: string;
}

const productDetails: { [key: string]: Product } = {};
  
  // Batch product queries (Shopify allows multiple IDs)
  for (let i = 0; i < uniqueProductIds.length; i += 10) {
    const batchIds = uniqueProductIds.slice(i, i + 10);
    
    const productsQuery = `#graphql
      query {
        ${batchIds.map((id, index) => `
          product${index}: product(id: "${id}") {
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
            totalInventory
            vendor
          }
        `).join('\n')}
      }`;
    
    const productsResponse = await admin.graphql(productsQuery);
    const productsData = await productsResponse.json();
    
    // Store in object
    Object.keys(productsData.data).forEach(key => {
      const product = productsData.data[key];
      if (product) {
        productDetails[product.id] = product;
      }
    });
  }
  
  // 4. Combine data
  const result = {
    orders: orders.map((order: { node: { lineItems: { edges: any[]; }; }; }) => ({
      ...order.node,
      lineItems: order.node.lineItems.edges.map((item: { node: { variant: { product: { id: string | number; }; }; }; }) => ({
        ...item.node,
        product: item.node.variant?.product ? 
          productDetails[item.node.variant.product.id] : null
      }))
    })),
    products: Object.values(productDetails),
    totalOrders: orders.length,
    totalUniqueProducts: uniqueProductIds.length
  };
  
  return result;
};