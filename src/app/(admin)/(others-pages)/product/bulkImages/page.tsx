"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { FiArrowLeft } from "react-icons/fi";
import BulkImageManager from "@/components/product/BulkImageManager";

export default function BulkImagesPage() {
  const router = useRouter();

  return (
    <div className="bg-white dark:bg-gray-800 p-4 sm:p-6 rounded-2xl shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-200 dark:border-gray-700 pb-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => router.push("/product")}
            className="p-2 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition"
          >
            <FiArrowLeft className="text-lg" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
              Bulk Image Upload
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              Upload product images in bulk, copy their URLs for your Excel sheet, or remove unused images.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => router.push("/product/bulkUpload")}
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition self-start sm:self-auto"
        >
          Go to Bulk Product Upload
        </button>
      </div>

      <BulkImageManager />
    </div>
  );
}
