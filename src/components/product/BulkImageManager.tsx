"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useDropzone } from "react-dropzone";
import { toast } from "react-toastify";
import {
  FiUploadCloud,
  FiCopy,
  FiCheck,
  FiTrash2,
  FiImage,
  FiSearch,
  FiX,
} from "react-icons/fi";

import { api } from "@/utils/axiosInstance";
import endPointApi from "@/utils/endPointApi";
import { compressImage } from "@/utils/imageCompression";
import Loader from "@/components/common/Loader";

export interface UploadedVendorImage {
  id?: string;
  _id?: string;
  file_name: string;
  image_url: string;
  size?: number;
  createdAt?: string;
}

const formatBytes = (bytes?: number) => {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export default function BulkImageManager() {
  const [images, setImages] = useState<UploadedVendorImage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [deletingIds, setDeletingIds] = useState<Record<string, boolean>>({});
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [previewImage, setPreviewImage] = useState<UploadedVendorImage | null>(null);

  const getId = (img: UploadedVendorImage) => String(img.id || img._id || "");

  const fetchImages = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await api.get(endPointApi.getBulkImages);
      if (res?.data?.success) {
        setImages(res.data.data || []);
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to load uploaded images");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchImages();
  }, [fetchImages]);

  const handleUploadFiles = useCallback(
    async (acceptedFiles: File[]) => {
      if (!acceptedFiles.length) return;
      setIsUploading(true);
      try {
        const fd = new FormData();
        for (const file of acceptedFiles.slice(0, 50)) {
          const compressed = await compressImage(file, 0.8);
          fd.append("images", compressed);
        }

        const res = await api.post(endPointApi.uploadBulkImages, fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        if (res?.data?.uploadedCount > 0) {
          toast.success(
            res.data.message || `${res.data.uploadedCount} image(s) uploaded`
          );
          await fetchImages();
        } else {
          toast.error(res?.data?.message || "Failed to upload images");
        }
      } catch (error: any) {
        toast.error(error?.response?.data?.message || "Failed to upload images");
      } finally {
        setIsUploading(false);
      }
    },
    [fetchImages]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: handleUploadFiles,
    accept: {
      "image/jpeg": [".jpeg", ".jpg"],
      "image/png": [".png"],
      "image/webp": [".webp"],
    },
    multiple: true,
    maxFiles: 50,
    disabled: isUploading,
  });

  const handleCopyUrl = async (img: UploadedVendorImage) => {
    const id = getId(img);
    try {
      await navigator.clipboard.writeText(img.image_url);
      setCopiedId(id);
      toast.success("Image URL copied!");
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      toast.error("Failed to copy URL");
    }
  };

  const handleCopySelectedUrls = async () => {
    if (selectedIds.length === 0) return;
    const urls = images
      .filter((img) => selectedIds.includes(getId(img)))
      .map((img) => img.image_url)
      .join(", ");
    try {
      await navigator.clipboard.writeText(urls);
      toast.success(`Copied ${selectedIds.length} image URL(s) (comma-separated)!`);
    } catch {
      toast.error("Failed to copy URLs");
    }
  };

  const handleRemoveImage = async (img: UploadedVendorImage) => {
    const id = getId(img);
    if (!id) return;
    setDeletingIds((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await api.delete(`${endPointApi.deleteBulkImage}/${id}`);
      if (res?.data?.success) {
        toast.success("Image removed");
        setImages((prev) => prev.filter((item) => getId(item) !== id));
        setSelectedIds((prev) => prev.filter((sid) => sid !== id));
      } else {
        toast.error(res?.data?.message || "Failed to remove image");
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to remove image");
    } finally {
      setDeletingIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleBulkRemove = async () => {
    if (selectedIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const res = await api.post(endPointApi.bulkDeleteBulkImages, {
        ids: selectedIds,
      });
      if (res?.data?.success) {
        toast.success(res.data.message || "Selected images removed");
        setImages((prev) => prev.filter((item) => !selectedIds.includes(getId(item))));
        setSelectedIds([]);
      } else {
        toast.error(res?.data?.message || "Failed to remove images");
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to remove images");
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const filteredImages = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return images;
    return images.filter(
      (img) =>
        (img.file_name || "").toLowerCase().includes(q) ||
        (img.image_url || "").toLowerCase().includes(q)
    );
  }, [images, search]);

  const allFilteredSelected =
    filteredImages.length > 0 &&
    filteredImages.every((img) => selectedIds.includes(getId(img)));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredImages.map(getId));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filteredImages.map(getId)]);
      setSelectedIds(Array.from(merged));
    }
  };

  return (
    <div className="space-y-5">
      {/* Dropzone */}
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center cursor-pointer transition-all ${
          isDragActive
            ? "border-blue-500 bg-blue-50/70 dark:bg-blue-900/20"
            : "border-gray-300 dark:border-gray-600 bg-slate-50/60 dark:bg-gray-900/40 hover:border-blue-400 hover:bg-blue-50/30"
        } ${isUploading ? "opacity-60 pointer-events-none" : ""}`}
      >
        <input {...getInputProps()} />
        <div className="flex flex-col items-center justify-center gap-2">
          <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 flex items-center justify-center">
            <FiUploadCloud className="text-2xl" />
          </div>
          {isUploading ? (
            <Loader type="button" text="Uploading images & generating URLs..." />
          ) : (
            <>
              <p className="text-sm sm:text-base font-bold text-gray-800 dark:text-white">
                {isDragActive
                  ? "Drop images here to upload..."
                  : "Drag & drop multiple product images here, or click to browse"}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Supports JPG, PNG, WEBP (up to 50 images at once). Copy generated URLs directly into your Bulk Upload Excel sheet.
              </p>
            </>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white dark:bg-gray-800 p-3 rounded-xl border border-gray-200 dark:border-gray-700">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-gray-600 dark:text-gray-300 px-2">
            Total Images: {images.length}
          </span>
          {filteredImages.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAll}
              className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
            >
              {allFilteredSelected ? "Unselect All" : "Select All"}
            </button>
          )}
          {selectedIds.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleCopySelectedUrls}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <FiCopy /> Copy {selectedIds.length} URLs (Comma-Separated)
              </button>
              <button
                type="button"
                onClick={handleBulkRemove}
                disabled={isBulkDeleting}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
              >
                <FiTrash2 /> {isBulkDeleting ? "Removing..." : `Remove (${selectedIds.length})`}
              </button>
            </>
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search by image name or URL..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-8 py-1.5 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-slate-50 dark:bg-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <FiX />
            </button>
          )}
        </div>
      </div>

      {/* Image Grid */}
      {isLoading ? (
        <div className="py-12 flex justify-center">
          <Loader type="button" text="Loading uploaded images..." />
        </div>
      ) : filteredImages.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-gray-200 dark:border-gray-700 rounded-2xl">
          <FiImage className="mx-auto text-3xl text-gray-300 mb-2" />
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
            {images.length === 0
              ? "No images uploaded yet. Upload images above to generate URLs for Excel."
              : "No images match your search."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredImages.map((img) => {
            const id = getId(img);
            const isSelected = selectedIds.includes(id);
            const isCopied = copiedId === id;
            const isDeleting = !!deletingIds[id];

            return (
              <div
                key={id}
                className={`group rounded-xl border bg-white dark:bg-gray-800 overflow-hidden shadow-sm transition-all flex flex-col ${
                  isSelected
                    ? "border-blue-500 ring-2 ring-blue-100 dark:ring-blue-900/40"
                    : "border-gray-200 dark:border-gray-700 hover:shadow-md"
                }`}
              >
                <div className="relative h-40 bg-slate-100 dark:bg-gray-900 overflow-hidden">
                  <img
                    src={img.image_url}
                    alt={img.file_name || "Uploaded"}
                    onClick={() => setPreviewImage(img)}
                    className="w-full h-full object-contain p-2 cursor-pointer transition-transform group-hover:scale-105"
                  />
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelect(id)}
                    className="absolute top-2.5 left-2.5 w-4 h-4 accent-blue-600 cursor-pointer rounded"
                  />
                  {img.size ? (
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/60 text-white text-[10px] font-medium">
                      {formatBytes(img.size)}
                    </span>
                  ) : null}
                </div>

                <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <p
                      className="text-xs font-semibold text-gray-800 dark:text-white truncate"
                      title={img.file_name}
                    >
                      {img.file_name || "Image"}
                    </p>
                    <input
                      type="text"
                      readOnly
                      value={img.image_url}
                      onClick={(e) => (e.target as HTMLInputElement).select()}
                      className="w-full text-[11px] px-2 py-1 rounded bg-slate-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 select-all"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(img)}
                      className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                        isCopied
                          ? "bg-emerald-600 text-white"
                          : "bg-blue-600 hover:bg-blue-700 text-white"
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <FiCheck /> Copied!
                        </>
                      ) : (
                        <>
                          <FiCopy /> Copy URL
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveImage(img)}
                      disabled={isDeleting}
                      title="Remove image"
                      className="py-1.5 px-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold flex items-center justify-center gap-1 transition disabled:opacity-50"
                    >
                      <FiTrash2 />
                      <span>{isDeleting ? "..." : "Remove"}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Image Preview Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-[200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-gray-900 rounded-2xl max-w-2xl w-full p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-gray-800 dark:text-white truncate">
                {previewImage.file_name}
              </p>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500"
              >
                <FiX />
              </button>
            </div>
            <div className="max-h-[70vh] flex items-center justify-center bg-slate-50 dark:bg-gray-800 rounded-xl overflow-hidden">
              <img
                src={previewImage.image_url}
                alt={previewImage.file_name}
                className="max-h-[68vh] object-contain"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={previewImage.image_url}
                className="flex-1 text-xs px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800 text-gray-700 dark:text-gray-200"
              />
              <button
                type="button"
                onClick={() => handleCopyUrl(previewImage)}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <FiCopy /> Copy URL
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
