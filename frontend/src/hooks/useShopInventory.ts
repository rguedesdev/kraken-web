"use client";

import { useCallback, useEffect, useState } from "react";

import { useUser } from "@/context/UserContext";
import { graphqlRequest } from "@/lib/graphql";
import { emptyShopInventory, SHOP_INVENTORY_EVENT, type ShopInventory, type ShopItem, type ShopItemType } from "@/lib/otamart";

function inventoryFrom(data: any): ShopInventory {
  return {
    balance: Number(data?.balance ?? 0),
    ownedItemIds: Array.isArray(data?.ownedItemIds) ? data.ownedItemIds : [],
    equipped: data?.equipped ?? {},
    transactions: Array.isArray(data?.transactions) ? data.transactions.map((transaction: any) => ({
      id: transaction.id,
      type: transaction.type,
      itemId: transaction.itemId ?? "",
      itemName: transaction.type === "CHAPTER_REWARD"
        ? String(transaction.description ?? "").replace(/( — Capítulo \d+).*/, "$1")
        : transaction.description,
      amount: transaction.amount,
      createdAt: transaction.createdAt,
    })) : [],
  };
}

async function publicInventoryFor(userID: string) {
  const data = await graphqlRequest<{ publicShopStyle: { equipped: ShopInventory["equipped"] } }>(
    `query PublicShopStyle($userID: ID!) { publicShopStyle(userID: $userID) { equipped { fontStyle fontColor animation frame } } }`,
    { userID },
  );
  return { ...emptyShopInventory(), equipped: data.publicShopStyle.equipped ?? {} };
}

export function useShopInventory(userID: string, _legacyUsername?: string) {
  const { authenticatedUser } = useUser();
  const isOwner = Boolean(authenticatedUser && authenticatedUser.id === userID);
  const [inventory, setInventory] = useState<ShopInventory>(emptyShopInventory);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    if (!userID || userID === "demo") {
      setInventory(emptyShopInventory());
      setReady(true);
      return;
    }
    try {
      if (isOwner) {
        try {
          const data = await graphqlRequest<{ myShopInventory: unknown }>(`query MyShopInventory {
            myShopInventory { balance ownedItemIds equipped { fontStyle fontColor animation frame } transactions { id type amount description itemId createdAt } }
          }`);
          setInventory(inventoryFrom(data.myShopInventory));
        } catch {
          setInventory(await publicInventoryFor(userID));
        }
      } else {
        setInventory(await publicInventoryFor(userID));
      }
    } catch {
      setInventory(emptyShopInventory());
    } finally {
      setReady(true);
    }
  }, [isOwner, userID]);

  useEffect(() => {
    let active = true;
    setReady(false);
    const load = async () => {
      if (!userID || userID === "demo") {
        if (active) { setInventory(emptyShopInventory()); setReady(true); }
        return;
      }
      try {
        if (isOwner) {
          try {
            const data = await graphqlRequest<{ myShopInventory: unknown }>(`query MyShopInventory {
              myShopInventory { balance ownedItemIds equipped { fontStyle fontColor animation frame } transactions { id type amount description itemId createdAt } }
            }`);
            if (active) setInventory(inventoryFrom(data.myShopInventory));
          } catch {
            const publicInventory = await publicInventoryFor(userID);
            if (active) setInventory(publicInventory);
          }
        } else {
          const publicInventory = await publicInventoryFor(userID);
          if (active) setInventory(publicInventory);
        }
      } catch {
        if (active) setInventory(emptyShopInventory());
      } finally {
        if (active) setReady(true);
      }
    };
    void load();
    const sync = () => { if (active) void refresh(); };
    window.addEventListener(SHOP_INVENTORY_EVENT, sync);
    return () => { active = false; window.removeEventListener(SHOP_INVENTORY_EVENT, sync); };
  }, [isOwner, refresh, userID]);

  const buyItem = useCallback(async (item: ShopItem) => {
    if (!isOwner) return false;
    try {
      const data = await graphqlRequest<{ purchaseShopItem: unknown }>(
        `mutation PurchaseShopItem($itemID: ID!) { purchaseShopItem(itemID: $itemID) { balance ownedItemIds equipped { fontStyle fontColor animation frame } transactions { id type amount description itemId createdAt } } }`,
        { itemID: item.id },
      );
      setInventory(inventoryFrom(data.purchaseShopItem));
      window.dispatchEvent(new Event(SHOP_INVENTORY_EVENT));
      return true;
    } catch {
      return false;
    }
  }, [isOwner]);

  const equipItem = useCallback(async (itemId: string, type: ShopItemType) => {
    if (!isOwner) return false;
    try {
      const data = await graphqlRequest<{ setShopItemEquipped: unknown }>(
        `mutation SetShopItemEquipped($itemID: ID, $type: ShopItemType!, $equipped: Boolean!) { setShopItemEquipped(itemID: $itemID, type: $type, equipped: $equipped) { balance ownedItemIds equipped { fontStyle fontColor animation frame } transactions { id type amount description itemId createdAt } } }`,
        { itemID: itemId, type, equipped: true },
      );
      setInventory(inventoryFrom(data.setShopItemEquipped));
      window.dispatchEvent(new Event(SHOP_INVENTORY_EVENT));
      return true;
    } catch { return false; }
  }, [isOwner]);

  const unequipType = useCallback(async (type: ShopItemType) => {
    if (!isOwner) return;
    try {
      const data = await graphqlRequest<{ setShopItemEquipped: unknown }>(
        `mutation SetShopItemEquipped($type: ShopItemType!, $equipped: Boolean!) { setShopItemEquipped(type: $type, equipped: $equipped) { balance ownedItemIds equipped { fontStyle fontColor animation frame } transactions { id type amount description itemId createdAt } } }`,
        { type, equipped: false },
      );
      setInventory(inventoryFrom(data.setShopItemEquipped));
      window.dispatchEvent(new Event(SHOP_INVENTORY_EVENT));
    } catch { /* Keep the last server-confirmed inventory. */ }
  }, [isOwner]);

  return { inventory, ready, buyItem, equipItem, unequipType };
}
