/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { IS_MAC } from "@utils/constants";
import definePlugin, { OptionType } from "@utils/types";

type SearchTabName = "messages" | "media" | "pins" | "links" | "files";

type SearchTabResponse = {
    total_results?: number;
    result_count?: number;
    count?: number;
    results?: unknown[];
    items?: unknown[];
    messages?: unknown[] | unknown[][];
    hits?: unknown[];
};

type SearchResponse = {
    tabs?: Partial<Record<SearchTabName, SearchTabResponse>>;
} & Partial<Record<SearchTabName, SearchTabResponse>>;

declare global {
    interface Window {
        globalDiscordSearch?: (query: string) => Promise<SearchResponse>;
    }
}

const TAB_NAMES: SearchTabName[] = ["messages", "media", "pins", "links", "files"];
const DEFAULT_LIMIT = 15;
const MAX_LINK_FILE_LIMIT = 10;

const settings = definePluginSettings({
    limit: {
        description: "Result limit for messages, media, and pins",
        type: OptionType.NUMBER,
        default: DEFAULT_LIMIT,
    },
    hotkeyEnabled: {
        description: "Enable the global search hotkey",
        type: OptionType.BOOLEAN,
        default: true,
    }
});

function getBaseLimit() {
    const rawLimit = Number(settings.store.limit);

    if (!Number.isFinite(rawLimit)) {
        return DEFAULT_LIMIT;
    }

    return Math.max(1, Math.floor(rawLimit));
}

function getTabLimit(tab: SearchTabName) {
    const limit = getBaseLimit();
    return tab === "links" || tab === "files"
        ? Math.min(limit, MAX_LINK_FILE_LIMIT)
        : limit;
}

function buildRequestBody(query: string) {
    return {
        tabs: {
            messages: {
                sort_by: "timestamp",
                sort_order: "desc",
                content: query,
                cursor: null,
                limit: getTabLimit("messages")
            },
            media: {
                sort_by: "timestamp",
                sort_order: "desc",
                has: ["image", "video"],
                content: query,
                cursor: null,
                limit: getTabLimit("media")
            },
            pins: {
                sort_by: "timestamp",
                sort_order: "desc",
                pinned: true,
                content: query,
                cursor: null,
                limit: getTabLimit("pins")
            },
            links: {
                sort_by: "timestamp",
                sort_order: "desc",
                has: ["link"],
                content: query,
                cursor: null,
                limit: getTabLimit("links")
            },
            files: {
                sort_by: "timestamp",
                sort_order: "desc",
                has: ["file"],
                content: query,
                cursor: null,
                limit: getTabLimit("files")
            }
        },
        track_exact_total_hits: false
    };
}

function flattenCount(value: unknown): number {
    if (!Array.isArray(value)) return 0;

    return value.reduce((count, entry) => {
        if (Array.isArray(entry)) {
            return count + flattenCount(entry);
        }

        return count + 1;
    }, 0);
}

function getTabResponse(response: SearchResponse, tab: SearchTabName) {
    return response.tabs?.[tab] ?? response[tab];
}

function countTabResults(tabData: SearchTabResponse | undefined) {
    if (!tabData) return 0;

    if (typeof tabData.total_results === "number") return tabData.total_results;
    if (typeof tabData.result_count === "number") return tabData.result_count;
    if (typeof tabData.count === "number") return tabData.count;
    if (Array.isArray(tabData.results)) return tabData.results.length;
    if (Array.isArray(tabData.items)) return tabData.items.length;
    if (Array.isArray(tabData.hits)) return tabData.hits.length;
    if (Array.isArray(tabData.messages)) return flattenCount(tabData.messages);

    return 0;
}

function buildSummary(response: SearchResponse) {
    return TAB_NAMES
        .map(tab => `${tab}: ${countTabResults(getTabResponse(response, tab))}`)
        .join("\n");
}

async function runSearch(query: string): Promise<SearchResponse> {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
        throw new Error("Search query cannot be empty.");
    }

    const response = await fetch("/api/v9/users/@me/messages/search/tabs", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(buildRequestBody(trimmedQuery))
    });

    if (!response.ok) {
        throw new Error(`Search request failed with ${response.status} ${response.statusText}`);
    }

    const data = await response.json() as SearchResponse;

    console.log("[GlobalSearch] Full response:", data);
    alert(`GlobalSearch results for "${trimmedQuery}":\n\n${buildSummary(data)}`);

    return data;
}

async function promptAndSearch() {
    const query = prompt("Global Discord search query:");
    if (!query?.trim()) return;

    try {
        await runSearch(query);
    } catch (error) {
        console.error("[GlobalSearch] Search failed:", error);
        alert(`GlobalSearch failed: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function isEditableTarget(target: EventTarget | null) {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;

    return target instanceof HTMLInputElement
        || target instanceof HTMLTextAreaElement
        || target instanceof HTMLSelectElement;
}

function onKeydown(event: KeyboardEvent) {
    if (!settings.store.hotkeyEnabled || event.repeat || isEditableTarget(event.target)) {
        return;
    }

    const modifierPressed = IS_MAC ? event.metaKey : event.ctrlKey;
    if (!modifierPressed || !event.shiftKey || event.key.toLowerCase() !== "k") {
        return;
    }

    event.preventDefault();
    void promptAndSearch();
}

export default definePlugin({
    name: "GlobalSearch",
    description: "Adds a simple global Discord message search hotkey using Discord's authenticated client session",
    authors: [{
        name: "OpenAI",
        id: 0n,
    }],
    settings,

    start() {
        document.addEventListener("keydown", onKeydown);
        window.globalDiscordSearch = runSearch;
    },

    stop() {
        document.removeEventListener("keydown", onKeydown);
        delete window.globalDiscordSearch;
    }
});
