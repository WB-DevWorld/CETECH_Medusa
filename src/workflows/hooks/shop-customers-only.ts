import { createCustomerAccountWorkflow } from "@medusajs/medusa/core-flows"
import { MedusaError, Modules } from "@medusajs/framework/utils"

/**
 * A customer account is made only for a person a shop signed in (CM-036).
 */
createCustomerAccountWorkflow.hooks.validate(async ({ input }, { container }) => {
  const [identity] = await container.resolve(Modules.AUTH).listAuthIdentities({ id: [input.authIdentityId] }, { relations: ["provider_identities"] })
  if (!identity?.provider_identities?.some((p) => p.provider === "shop")) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Customer accounts are made by signing in to a shop")
  }
})
