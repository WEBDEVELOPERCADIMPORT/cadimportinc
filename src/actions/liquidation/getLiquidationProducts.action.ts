import { defineAction, ActionError } from "astro:actions";
import { z } from "astro:schema";
import {
  fetchLiquidationProducts,
  type LiquidationProduct,
} from "../../services/liquidation/liquidation.service";

export interface GetLiquidationProductsResult {
  message: string;
  data: LiquidationProduct[];
}

export const getLiquidationProducts = defineAction({
  input: z
    .object({
      query: z.string().optional(),
      warehouse: z.string().optional(),
      expirationFrom: z.string().optional(),
      expirationTo: z.string().optional(),
    })
    .optional(),
  handler: async (input): Promise<GetLiquidationProductsResult> => {
    try {
      const products = await fetchLiquidationProducts(input);

      return {
        message: "Liquidation products retrieved successfully",
        data: products,
      };
    } catch (error) {
      throw new ActionError({
        code: "INTERNAL_SERVER_ERROR",
        message:
          error instanceof Error
            ? error.message
            : "Failed to retrieve liquidation products",
      });
    }
  },
});
