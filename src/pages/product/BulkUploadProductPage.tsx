"use client";

import React, { useEffect, useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  FiArrowLeft,
  FiDownload,
  FiUpload,
  FiPlus,
  FiTrash2,
  FiCopy,
  FiChevronDown,
  FiChevronUp,
  FiImage,
  FiAlertCircle,
  FiCheckCircle,
} from "react-icons/fi";
import { FaFileExcel } from "react-icons/fa";

import { api } from "@/utils/axiosInstance";
import endPointApi from "@/utils/endPointApi";
import { compressImage } from "@/utils/imageCompression";
import SearchableDropdown from "@/components/common/SearchableDropdown";
import Input from "@/components/common/Input";
import Label from "@/components/form/Label";
import Loader from "@/components/common/Loader";
import Checkbox from "@/components/form/input/Checkbox";
import BulkImageManager from "@/components/product/BulkImageManager";

interface CustomAttributeItemType {
  label: string;
  options: string[];
}

interface CustomAttributeDef {
  name: string;
  mode: "options" | "grouped";
  options: string[];
  item_types: CustomAttributeItemType[];
}

interface ProductCustomAttributeValue {
  attribute_name: string;
  item_type: string;
  values: string[];
}

interface MonthRow {
  month: string;
  price: string;
  cancelPrice: string;
}

interface SpecRow {
  specification: string;
  detail: string;
}

interface BulkProductRow {
  uid: string;
  product_name: string;
  category_id: string;
  sub_category_id: string;
  product_type_id: string;
  pricing_type: "free" | "paid";
  billing_type: "day" | "month" | "hourly" | "";
  months: MonthRow[];
  price: string;
  cancel_price: string;
  deposit_amount: string;
  available_quantity: string;
  gst: string;
  hsnCode: string;
  sku: string;
  custom_attributes: ProductCustomAttributeValue[];
  is_new: boolean;
  weight: string;
  length: string;
  breadth: string;
  height: string;
  hashtags: string;
  product_details: SpecRow[];
  description: string;
  main_image_url: string;
  main_image_file: File | null;
  main_image_preview: string;
  sub_image_urls: string[];
  sub_image_files: File[];
  sub_image_previews: string[];
  expanded: boolean;
  serverError?: string;
}

const createUid = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const createEmptyRow = (defaultSellId = ""): BulkProductRow => ({
  uid: createUid(),
  product_name: "",
  category_id: "",
  sub_category_id: "",
  product_type_id: defaultSellId,
  pricing_type: "free",
  billing_type: "",
  months: [{ month: "", price: "", cancelPrice: "" }],
  price: "",
  cancel_price: "",
  deposit_amount: "",
  available_quantity: "1",
  gst: "18",
  hsnCode: "",
  sku: "",
  custom_attributes: [],
  is_new: false,
  weight: "0.5",
  length: "10",
  breadth: "10",
  height: "10",
  hashtags: "",
  product_details: [{ specification: "", detail: "" }],
  description: "",
  main_image_url: "",
  main_image_file: null,
  main_image_preview: "",
  sub_image_urls: [],
  sub_image_files: [],
  sub_image_previews: [],
  expanded: false,
});

const GST_OPTIONS = [
  { label: "0%", value: "0" },
  { label: "5%", value: "5" },
  { label: "12%", value: "12" },
  { label: "18%", value: "18" },
  { label: "28%", value: "28" },
];

const PRICING_OPTIONS = [
  { label: "Free", value: "free" },
  { label: "Paid (Base ₹10)", value: "paid" },
];

const BILLING_OPTIONS = [
  { label: "Daily", value: "day" },
  { label: "Monthly", value: "month" },
  { label: "Hourly", value: "hourly" },
];

const normalizeHashtagInput = (value: string) =>
  value.replace(/(^|,\s*)(?!#)(?=\S)/g, "$1#");

export default function BulkUploadProductPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [categoriesData, setCategoriesData] = useState<any[]>([]);
  const [productTypeOptions, setProductTypeOptions] = useState<{ label: string; value: string }[]>([]);
  const [listingTypeIdMap, setListingTypeIdMap] = useState<Record<string, string>>({});
  const [monthOptions, setMonthOptions] = useState<{ label: string; value: string }[]>([]);
  const [hasGst, setHasGst] = useState<boolean>(false);
  const [freeProductCount, setFreeProductCount] = useState<number>(0);

  const [rows, setRows] = useState<BulkProductRow[]>([createEmptyRow()]);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [isParsingExcel, setIsParsingExcel] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showValidationErrors, setShowValidationErrors] = useState(false);
  const [activeTab, setActiveTab] = useState<"products" | "images">("products");

  useEffect(() => {
    const init = async () => {
      try {
        setIsLoadingInitial(true);
        const [catRes, dropRes, kycRes, prodRes] = await Promise.allSettled([
          api.get(endPointApi.postCategoryList, {}),
          api.get(endPointApi.postProductDropDownList, {}),
          api.post(endPointApi.postFetchVendorKYCFormData as string),
          api.get(endPointApi.postAllVendorProductList),
        ]);

        if (catRes.status === "fulfilled" && catRes.value?.data?.data) {
          setCategoriesData(catRes.value.data.data || []);
        }

        let defaultSellId = "";
        if (dropRes.status === "fulfilled" && dropRes.value?.data) {
          const d = dropRes.value.data;
          const pTypes =
            d.products_type?.map((item: any) => ({
              value: String(item.id),
              label: item.product_type,
            })) || [];
          setProductTypeOptions(pTypes);
          const sellOpt = pTypes.find((t: any) => t.label?.toLowerCase() === "sell");
          if (sellOpt) defaultSellId = sellOpt.value;

          const idMap: Record<string, string> = {};
          d.products_listing_type?.forEach((item: any) => {
            const name = item.name?.toLowerCase();
            if (name === "daily") idMap["day"] = String(item.id);
            else if (name === "hourly") idMap["hourly"] = String(item.id);
            else if (name === "monthly") idMap["month"] = String(item.id);
          });
          setListingTypeIdMap(idMap);

          setMonthOptions(
            d.products_months?.map((item: any) => ({
              value: String(item.id),
              label: item.month_name,
            })) || []
          );
        }

        if (kycRes.status === "fulfilled" && kycRes.value?.data?.data) {
          const kd = kycRes.value.data.data;
          setHasGst(!!(kd.Identity?.gst_number || kd.gst_number));
        }

        if (prodRes.status === "fulfilled" && Array.isArray(prodRes.value?.data?.data)) {
          const prods = prodRes.value.data.data;
          const freeCount = prods.filter(
            (p: any) => p.pricing_type === "free" && ["active", "draft"].includes(p.status)
          ).length;
          setFreeProductCount(freeCount);
        }

        if (defaultSellId) {
          setRows((prev) =>
            prev.map((r) => (r.product_type_id ? r : { ...r, product_type_id: defaultSellId }))
          );
        }
      } catch (err) {
        console.error("Failed loading bulk upload metadata", err);
      } finally {
        setIsLoadingInitial(false);
      }
    };
    init();
  }, []);

  const defaultSellId = useMemo(
    () => productTypeOptions.find((t) => t.label?.toLowerCase() === "sell")?.value || "",
    [productTypeOptions]
  );

  const categoryOptions = useMemo(
    () =>
      categoriesData.map((c: any) => ({
        value: String(c.categories_id || c.id),
        label: c.categories_name || c.name,
        image: c.image,
      })),
    [categoriesData]
  );

  const getSubCategoriesForCategory = (categoryId: string) => {
    if (!categoryId) return [];
    const cat = categoriesData.find(
      (c: any) => String(c.categories_id || c.id) === String(categoryId)
    );
    return (cat?.subcategories || []).map((s: any) => ({
      value: String(s.subcategory_id || s.id),
      label: s.subcategory_name || s.name,
      image: s.image,
      gst: s.gst ?? 0,
      hsnCodes: s.hsnCodes || [],
      custom_attributes: s.custom_attributes || [],
    }));
  };

  const getActiveCustomAttributes = (categoryId: string, subCategoryId: string): CustomAttributeDef[] => {
    if (!categoryId) return [];
    const cat = categoriesData.find(
      (c: any) => String(c.categories_id || c.id) === String(categoryId)
    );
    const sub = (cat?.subcategories || []).find(
      (s: any) => String(s.subcategory_id || s.id) === String(subCategoryId)
    );
    const subAttrs: CustomAttributeDef[] = Array.isArray(sub?.custom_attributes)
      ? sub.custom_attributes
      : [];
    const catAttrs: CustomAttributeDef[] = Array.isArray(cat?.custom_attributes)
      ? cat.custom_attributes
      : [];
    return subAttrs.length > 0 ? subAttrs : catAttrs;
  };

  const getListingTypeLabel = (productTypeId: string) =>
    productTypeOptions.find((p) => String(p.value) === String(productTypeId))?.label || "";

  const updateRow = (uid: string, updater: (row: BulkProductRow) => BulkProductRow) => {
    setRows((prev) => prev.map((r) => (r.uid === uid ? updater(r) : r)));
  };

  const getRowErrors = (row: BulkProductRow): string[] => {
    const errs: string[] = [];
    if (!row.product_name.trim()) errs.push("Product name");
    if (!row.category_id) errs.push("Category");
    if (!row.sub_category_id) errs.push("Sub Category");
    if (!row.product_type_id) errs.push("Listing Type");

    const typeLabel = getListingTypeLabel(row.product_type_id).toLowerCase();
    if (typeLabel === "rent") {
      if (!row.billing_type) {
        errs.push("Billing Type");
      } else if (row.billing_type === "month") {
        const hasValidMonth = row.months.some(
          (m) => m.month && m.price.trim() && m.cancelPrice.trim()
        );
        if (!hasValidMonth) errs.push("Month + Price + Cancel Price");
      } else {
        if (!row.price.trim()) errs.push("Price");
        if (!row.cancel_price.trim()) errs.push("Cancel Price");
      }
    } else {
      if (!row.price.trim()) errs.push("Price");
      if (!row.cancel_price.trim()) errs.push("Cancel Price");
    }

    if (!row.description.trim()) errs.push("Description");
    if (!row.main_image_file && !row.main_image_url.trim()) errs.push("Main Image");
    return errs;
  };

  const handleDownloadTemplate = async () => {
    try {
      setIsDownloadingTemplate(true);
      const res = await api.get(endPointApi.downloadBulkProductTemplate, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "upleex-bulk-products-template.xlsx");
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Excel template downloaded with live Category & Sub Category dropdowns!");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to download Excel template");
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    setIsParsingExcel(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.post(endPointApi.parseBulkProductExcel, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const parsedRows: any[] = res?.data?.data || [];
      if (!parsedRows.length) {
        toast.warning("No product rows found in the uploaded file.");
        return;
      }

      const mapped: BulkProductRow[] = parsedRows.map((p) => {
        const subcats = getSubCategoriesForCategory(p.category_id || "");
        const matchedSub = subcats.find((s: any) => s.value === p.sub_category_id);
        const gstVal =
          p.gst !== undefined && p.gst !== ""
            ? String(p.gst)
            : matchedSub
              ? String(matchedSub.gst ?? 18)
              : "18";

        return {
          uid: createUid(),
          product_name: p.product_name || "",
          category_id: p.category_id || "",
          sub_category_id: p.sub_category_id || "",
          product_type_id: p.product_type_id || defaultSellId,
          pricing_type: p.pricing_type === "paid" ? "paid" : "free",
          billing_type: p.billing_type || "",
          months:
            Array.isArray(p.months) && p.months.length > 0
              ? p.months
              : [{ month: "", price: "", cancelPrice: "" }],
          price: p.price || "",
          cancel_price: p.cancel_price || "",
          deposit_amount: p.deposit_amount || "",
          available_quantity: p.available_quantity || "1",
          gst: gstVal,
          hsnCode: p.hsnCode || "",
          sku: p.sku || "",
          custom_attributes: Array.isArray(p.custom_attributes) ? p.custom_attributes : [],
          is_new: Boolean(p.is_new),
          weight: p.weight || "0.5",
          length: p.length || "10",
          breadth: p.breadth || "10",
          height: p.height || "10",
          hashtags: p.hashtags || "",
          product_details:
            Array.isArray(p.product_details) && p.product_details.length > 0
              ? p.product_details.map((d: any) => ({
                  specification: d.specification || "",
                  detail: d.detail || "",
                }))
              : [{ specification: "", detail: "" }],
          description: p.description || "",
          main_image_url: p.main_image_url || "",
          main_image_file: null,
          main_image_preview: p.main_image_url || "",
          sub_image_urls: Array.isArray(p.sub_image_urls) ? p.sub_image_urls : [],
          sub_image_files: [],
          sub_image_previews: Array.isArray(p.sub_image_urls) ? p.sub_image_urls : [],
          expanded: false,
        };
      });

      setRows((prev) => {
        const isSingleBlankRow =
          prev.length === 1 &&
          !prev[0].product_name.trim() &&
          !prev[0].category_id &&
          !prev[0].price.trim();
        return isSingleBlankRow ? mapped : [...prev, ...mapped];
      });
      setShowValidationErrors(true);
      toast.success(`Loaded ${mapped.length} product${mapped.length > 1 ? "s" : ""} from Excel. Review & upload!`);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to parse uploaded Excel file");
    } finally {
      setIsParsingExcel(false);
    }
  };

  const handleAddRows = (count = 1) => {
    const extra = Array.from({ length: count }, () => createEmptyRow(defaultSellId));
    setRows((prev) => [...prev, ...extra]);
  };

  const handleDuplicateRow = (row: BulkProductRow) => {
    const clone: BulkProductRow = {
      ...row,
      uid: createUid(),
      sku: "",
      main_image_file: row.main_image_file,
      main_image_preview: row.main_image_preview,
      sub_image_files: [...row.sub_image_files],
      sub_image_previews: [...row.sub_image_previews],
      months: row.months.map((m) => ({ ...m })),
      product_details: row.product_details.map((d) => ({ ...d })),
      custom_attributes: row.custom_attributes.map((a) => ({
        ...a,
        values: [...a.values],
      })),
      serverError: undefined,
    };
    setRows((prev) => {
      const idx = prev.findIndex((r) => r.uid === row.uid);
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
  };

  const handleRemoveRow = (uid: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.uid !== uid) : [createEmptyRow(defaultSellId)]));
  };

  const handleRowMainImage = async (uid: string, file: File | null) => {
    if (!file) return;
    const compressed = await compressImage(file, 0.8);
    const preview = URL.createObjectURL(compressed);
    updateRow(uid, (r) => ({
      ...r,
      main_image_file: compressed,
      main_image_preview: preview,
    }));
  };

  const handleRowSubImages = async (uid: string, files: FileList | null) => {
    if (!files || !files.length) return;
    const selected = Array.from(files).slice(0, 4);
    const compressedList: File[] = [];
    const previews: string[] = [];
    for (const f of selected) {
      const c = await compressImage(f, 0.8);
      compressedList.push(c);
      previews.push(URL.createObjectURL(c));
    }
    updateRow(uid, (r) => ({
      ...r,
      sub_image_files: compressedList,
      sub_image_previews: previews,
    }));
  };

  const handleSubmitAll = async () => {
    if (isSubmitting) return;
    setShowValidationErrors(true);

    const invalidRows = rows
      .map((r, i) => ({ index: i, errors: getRowErrors(r) }))
      .filter((x) => x.errors.length > 0);

    if (invalidRows.length > 0) {
      const first = invalidRows[0];
      toast.error(
        `Row ${first.index + 1} is missing: ${first.errors.join(", ")}. Expand row details to fix.`
      );
      // Auto-expand first invalid row
      const firstUid = rows[first.index].uid;
      updateRow(firstUid, (r) => ({ ...r, expanded: true }));
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();

      const payloadRows = rows.map((r, idx) => {
        if (r.main_image_file) {
          formData.append(`main_image_${idx}`, r.main_image_file);
        }
        r.sub_image_files.forEach((f) => {
          formData.append(`sub_images_${idx}`, f);
        });

        const cleanedAttrs = r.custom_attributes.filter((a) => a.values.length > 0);
        const primaryAttr = cleanedAttrs[0];

        return {
          product_name: r.product_name.trim(),
          category_id: r.category_id,
          sub_category_id: r.sub_category_id,
          product_type_id: r.product_type_id,
          pricing_type: r.pricing_type,
          billing_type: r.billing_type,
          product_listing_type_id:
            r.billing_type && listingTypeIdMap[r.billing_type]
              ? listingTypeIdMap[r.billing_type]
              : "",
          months: r.billing_type === "month" ? r.months : [],
          price: r.price.trim(),
          cancel_price: r.cancel_price.trim(),
          deposit_amount: r.deposit_amount.trim(),
          available_quantity: r.available_quantity.trim() || "1",
          gst: r.gst,
          hsnCode: r.hsnCode.trim(),
          sku: r.sku.trim(),
          custom_attributes: cleanedAttrs,
          fashion_item_type: primaryAttr
            ? primaryAttr.item_type || primaryAttr.attribute_name
            : "",
          sizes: primaryAttr ? primaryAttr.values : [],
          is_new: r.is_new,
          weight: r.weight || "0.5",
          length: r.length || "10",
          breadth: r.breadth || "10",
          height: r.height || "10",
          hashtags: r.hashtags.trim(),
          product_details: r.product_details.filter(
            (d) => d.specification.trim() && d.detail.trim()
          ),
          description: r.description.trim(),
          main_image_url: r.main_image_file ? "" : r.main_image_url.trim(),
          sub_image_urls: r.sub_image_files.length ? [] : r.sub_image_urls,
        };
      });

      formData.append("products", JSON.stringify(payloadRows));

      const res = await api.post(endPointApi.bulkCreateProducts, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const data = res?.data;
      if (data?.createdCount > 0 && data?.failedCount === 0) {
        toast.success(data.message || `${data.createdCount} products uploaded!`);
        setTimeout(() => router.push("/product"), 700);
        return;
      }

      if (data?.results && Array.isArray(data.results)) {
        const failedIndices = new Map<number, string>();
        data.results.forEach((r: any) => {
          if (!r.success) {
            failedIndices.set(r.index, r.error || "Failed to upload");
          }
        });

        if (data.createdCount > 0) {
          toast.warning(
            `${data.createdCount} uploaded, ${data.failedCount} failed. Fix the remaining rows below.`
          );
        } else {
          toast.error(data.message || "Bulk upload failed");
        }

        setRows((prev) =>
          prev
            .map((row, idx) =>
              failedIndices.has(idx)
                ? { ...row, serverError: failedIndices.get(idx), expanded: true }
                : null
            )
            .filter(Boolean) as BulkProductRow[]
        );
      } else {
        toast.error(data?.message || "Bulk upload failed");
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Bulk upload failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingInitial) {
    return (
      <div className="bg-white dark:bg-gray-800 p-10 rounded-2xl flex items-center justify-center min-h-[400px]">
        <Loader type="button" text="Loading categories & dropdowns..." />
      </div>
    );
  }

  const freeLimit = hasGst ? 3 : 1;

  return (
    <div className="bg-white dark:bg-gray-800 p-4 sm:p-6 rounded-2xl shadow-sm space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-gray-200 dark:border-gray-700 pb-4">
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
              Bulk Product Upload
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              Download the Excel template (with Category &amp; Sub Category dropdowns), fill &amp; import it, or add rows directly below.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-semibold border border-blue-200">
            Free Slots Used: {freeProductCount} / {freeLimit} {hasGst ? "(GST Verified)" : "(No GST)"}
          </span>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("products")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition flex items-center gap-2 ${
            activeTab === "products"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:bg-slate-200"
          }`}
        >
          <FaFileExcel />
          <span>Bulk Product Upload (Excel / Table)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("images")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition flex items-center gap-2 ${
            activeTab === "images"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:bg-slate-200"
          }`}
        >
          <FiImage />
          <span>Bulk Image Upload (Copy URLs for Excel)</span>
        </button>
      </div>

      {activeTab === "images" ? (
        <BulkImageManager />
      ) : (
        <>

      {/* Excel Action Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-gradient-to-r from-slate-50 to-blue-50/60 dark:from-gray-900 dark:to-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            disabled={isDownloadingTemplate}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-sm shadow-sm transition disabled:opacity-60"
          >
            <FaFileExcel className="text-base" />
            <span>
              {isDownloadingTemplate ? "Generating Excel..." : "Download Excel Template"}
            </span>
            <FiDownload />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleExcelUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isParsingExcel}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm shadow-sm transition disabled:opacity-60"
          >
            <FiUpload />
            <span>{isParsingExcel ? "Reading Excel..." : "Upload Filled Excel / CSV"}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleAddRows(1)}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-xl font-semibold text-sm transition"
          >
            <FiPlus /> Add Row
          </button>
          <button
            type="button"
            onClick={() => handleAddRows(5)}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-xl font-semibold text-sm transition"
          >
            <FiPlus /> +5 Rows
          </button>
        </div>
      </div>

      {/* Spreadsheet Table */}
      <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1380px]">
          <thead>
            <tr className="bg-slate-100 dark:bg-gray-900 text-[12px] font-bold text-slate-700 dark:text-gray-200 border-b border-gray-200 dark:border-gray-700">
              <th className="p-2.5 w-10 text-center">#</th>
              <th className="p-2.5 min-w-[190px]">Product Name *</th>
              <th className="p-2.5 min-w-[180px]">Category *</th>
              <th className="p-2.5 min-w-[180px]">Sub Category *</th>
              <th className="p-2.5 min-w-[120px]">Listing Type *</th>
              <th className="p-2.5 min-w-[130px]">Billing (Rent)</th>
              <th className="p-2.5 min-w-[115px]">Price *</th>
              <th className="p-2.5 min-w-[115px]">Cancel Price *</th>
              <th className="p-2.5 min-w-[80px]">Qty</th>
              <th className="p-2.5 min-w-[100px]">GST %</th>
              <th className="p-2.5 min-w-[130px]">Pricing Plan</th>
              <th className="p-2.5 min-w-[150px]">Main Image *</th>
              <th className="p-2.5 min-w-[140px]">Details &amp; Attrs</th>
              <th className="p-2.5 w-24 text-center">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-200 dark:divide-gray-700 text-sm">
            {rows.map((row, idx) => {
              const subOptions = getSubCategoriesForCategory(row.category_id);
              const selectedSubObj = subOptions.find(
                (s: any) => String(s.value) === String(row.sub_category_id)
              );
              const typeLabel = getListingTypeLabel(row.product_type_id).toLowerCase();
              const isRent = typeLabel === "rent";
              const isMonthlyRent = isRent && row.billing_type === "month";
              const activeAttrs = getActiveCustomAttributes(
                row.category_id,
                row.sub_category_id
              );
              const rowErrors = getRowErrors(row);
              const isReady = rowErrors.length === 0;

              return (
                <React.Fragment key={row.uid}>
                  <tr
                    className={`align-top ${
                      row.serverError
                        ? "bg-red-50/60 dark:bg-red-900/10"
                        : "hover:bg-slate-50/60 dark:hover:bg-gray-800/60"
                    }`}
                  >
                    <td className="p-2.5 text-center font-semibold text-gray-600 dark:text-gray-300">
                      <div className="flex flex-col items-center gap-1 pt-2">
                        <span>{idx + 1}</span>
                        {isReady ? (
                          <FiCheckCircle className="text-emerald-600" title="Ready to upload" />
                        ) : (
                          <FiAlertCircle
                            className={showValidationErrors ? "text-red-500" : "text-amber-500"}
                            title={`Missing: ${rowErrors.join(", ")}`}
                          />
                        )}
                      </div>
                    </td>

                    {/* Product Name */}
                    <td className="p-2">
                      <Input
                        placeholder="Product name"
                        value={row.product_name}
                        onChange={(e) =>
                          updateRow(row.uid, (r) => ({
                            ...r,
                            product_name: e.target.value,
                            serverError: undefined,
                          }))
                        }
                        error={showValidationErrors && !row.product_name.trim()}
                        className="h-9 text-xs"
                      />
                    </td>

                    {/* Category */}
                    <td className="p-2">
                      <SearchableDropdown
                        searchable
                        usePortal
                        options={categoryOptions}
                        value={row.category_id || null}
                        placeholder="Category"
                        error={showValidationErrors && !row.category_id}
                        onChange={(val) => {
                          updateRow(row.uid, (r) => ({
                            ...r,
                            category_id: val,
                            sub_category_id: "",
                            custom_attributes: [],
                            hsnCode: "",
                            serverError: undefined,
                          }));
                        }}
                      />
                    </td>

                    {/* Sub Category */}
                    <td className="p-2">
                      <SearchableDropdown
                        searchable
                        usePortal
                        options={subOptions}
                        value={row.sub_category_id || null}
                        placeholder={row.category_id ? "Sub Category" : "Pick category"}
                        disabled={!row.category_id}
                        error={showValidationErrors && !row.sub_category_id}
                        onChange={(val) => {
                          const sub = subOptions.find((s: any) => String(s.value) === String(val));
                          updateRow(row.uid, (r) => ({
                            ...r,
                            sub_category_id: val,
                            gst: sub?.gst !== undefined ? String(sub.gst) : r.gst,
                            hsnCode:
                              sub?.hsnCodes?.length > 0 ? String(sub.hsnCodes[0].code || "") : "",
                            custom_attributes: [],
                            serverError: undefined,
                          }));
                        }}
                      />
                    </td>

                    {/* Listing Type */}
                    <td className="p-2">
                      <SearchableDropdown
                        usePortal
                        searchable={false}
                        options={productTypeOptions}
                        value={row.product_type_id || null}
                        placeholder="Type"
                        error={showValidationErrors && !row.product_type_id}
                        onChange={(val) => {
                          updateRow(row.uid, (r) => ({
                            ...r,
                            product_type_id: val,
                            billing_type: "",
                            serverError: undefined,
                          }));
                        }}
                      />
                    </td>

                    {/* Billing Type (if Rent) */}
                    <td className="p-2">
                      {isRent ? (
                        <SearchableDropdown
                          usePortal
                          searchable={false}
                          options={BILLING_OPTIONS}
                          value={row.billing_type || null}
                          placeholder="Billing"
                          error={showValidationErrors && !row.billing_type}
                          onChange={(val) =>
                            updateRow(row.uid, (r) => ({
                              ...r,
                              billing_type: val as "day" | "month" | "hourly",
                              serverError: undefined,
                            }))
                          }
                        />
                      ) : (
                        <div className="h-9 flex items-center px-2 text-xs text-gray-400">N/A (Sell)</div>
                      )}
                    </td>

                    {/* Price */}
                    <td className="p-2">
                      {isMonthlyRent ? (
                        <button
                          type="button"
                          onClick={() =>
                            updateRow(row.uid, (r) => ({ ...r, expanded: true }))
                          }
                          className="h-9 w-full px-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100"
                        >
                          {row.months.filter((m) => m.month && m.price).length} Month(s)
                        </button>
                      ) : (
                        <Input
                          placeholder="Price"
                          value={row.price}
                          onChange={(e) =>
                            updateRow(row.uid, (r) => ({
                              ...r,
                              price: e.target.value.replace(/[^0-9.]/g, ""),
                            }))
                          }
                          error={showValidationErrors && !row.price.trim()}
                          className="h-9 text-xs"
                        />
                      )}
                    </td>

                    {/* Cancel Price */}
                    <td className="p-2">
                      {isMonthlyRent ? (
                        <div className="h-9 flex items-center px-2 text-xs text-gray-400">
                          In details
                        </div>
                      ) : (
                        <Input
                          placeholder="MRP"
                          value={row.cancel_price}
                          onChange={(e) =>
                            updateRow(row.uid, (r) => ({
                              ...r,
                              cancel_price: e.target.value.replace(/[^0-9.]/g, ""),
                            }))
                          }
                          error={showValidationErrors && !row.cancel_price.trim()}
                          className="h-9 text-xs"
                        />
                      )}
                    </td>

                    {/* Qty */}
                    <td className="p-2">
                      <Input
                        placeholder="Qty"
                        value={row.available_quantity}
                        onChange={(e) =>
                          updateRow(row.uid, (r) => ({
                            ...r,
                            available_quantity: e.target.value.replace(/\D/g, "").slice(0, 6),
                          }))
                        }
                        className="h-9 text-xs"
                      />
                    </td>

                    {/* GST */}
                    <td className="p-2">
                      <SearchableDropdown
                        usePortal
                        searchable={false}
                        options={GST_OPTIONS}
                        value={row.gst}
                        placeholder="GST"
                        onChange={(val) => updateRow(row.uid, (r) => ({ ...r, gst: val }))}
                      />
                    </td>

                    {/* Pricing Plan */}
                    <td className="p-2">
                      <SearchableDropdown
                        usePortal
                        searchable={false}
                        options={PRICING_OPTIONS}
                        value={row.pricing_type}
                        placeholder="Plan"
                        onChange={(val) =>
                          updateRow(row.uid, (r) => ({
                            ...r,
                            pricing_type: val === "paid" ? "paid" : "free",
                          }))
                        }
                      />
                    </td>

                    {/* Main Image */}
                    <td className="p-2">
                      <div className="flex items-center gap-2">
                        {row.main_image_preview ? (
                          <img
                            src={row.main_image_preview}
                            alt="Main"
                            className="w-9 h-9 rounded border object-cover shrink-0"
                          />
                        ) : (
                          <div
                            className={`w-9 h-9 rounded border flex items-center justify-center shrink-0 ${
                              showValidationErrors && !row.main_image_file && !row.main_image_url.trim()
                                ? "border-red-400 bg-red-50 text-red-500"
                                : "border-gray-200 bg-gray-50 text-gray-400"
                            }`}
                          >
                            <FiImage />
                          </div>
                        )}
                        <label className="cursor-pointer px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-50 text-xs font-medium text-gray-700 dark:text-gray-200 whitespace-nowrap">
                          {row.main_image_preview ? "Change" : "Upload"}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) =>
                              handleRowMainImage(row.uid, e.target.files?.[0] || null)
                            }
                          />
                        </label>
                      </div>
                    </td>

                    {/* Details & Custom Attrs Toggle */}
                    <td className="p-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateRow(row.uid, (r) => ({ ...r, expanded: !r.expanded }))
                        }
                        className={`w-full h-9 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-between gap-1 transition ${
                          row.expanded
                            ? "bg-blue-600 text-white border-blue-600"
                            : showValidationErrors && !row.description.trim()
                              ? "bg-red-50 text-red-700 border-red-300"
                              : "bg-slate-50 dark:bg-gray-800 text-slate-700 dark:text-gray-200 border-gray-200 dark:border-gray-600 hover:bg-slate-100"
                        }`}
                      >
                        <span className="truncate">
                          {activeAttrs.length > 0 ? `Attrs (${activeAttrs.length}) + Info` : "Desc & Info"}
                        </span>
                        {row.expanded ? <FiChevronUp /> : <FiChevronDown />}
                      </button>
                    </td>

                    {/* Row Actions */}
                    <td className="p-2">
                      <div className="flex items-center justify-center gap-1 pt-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicateRow(row)}
                          title="Duplicate row"
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition"
                        >
                          <FiCopy />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.uid)}
                          title="Remove row"
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition"
                        >
                          <FiTrash2 />
                        </button>
                      </div>
                    </td>
                  </tr>

                  {/* Expanded Row Details Drawer */}
                  {row.expanded && (
                    <tr className="bg-slate-50/80 dark:bg-gray-900/50">
                      <td colSpan={14} className="p-4 border-t border-dashed border-gray-300 dark:border-gray-700">
                        {row.serverError && (
                          <div className="mb-3 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                            Upload Error: {row.serverError}
                          </div>
                        )}
                        {showValidationErrors && rowErrors.length > 0 && (
                          <div className="mb-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
                            Required fields missing: {rowErrors.join(", ")}
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          {/* Description */}
                          <div className="md:col-span-2">
                            <Label required className="text-xs font-semibold mb-1">
                              Description
                            </Label>
                            <textarea
                              rows={3}
                              placeholder="Enter product description..."
                              value={row.description}
                              onChange={(e) =>
                                updateRow(row.uid, (r) => ({ ...r, description: e.target.value }))
                              }
                              className={`w-full rounded-lg border px-3 py-2 text-xs bg-white dark:bg-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                                showValidationErrors && !row.description.trim()
                                  ? "border-red-400"
                                  : "border-gray-300 dark:border-gray-600"
                              }`}
                            />
                          </div>

                          {/* HSN, SKU, Deposit */}
                          <div className="space-y-2">
                            <div>
                              <Label className="text-xs font-semibold mb-1">HSN Code</Label>
                              {selectedSubObj?.hsnCodes?.length > 0 ? (
                                <SearchableDropdown
                                  usePortal
                                  searchable
                                  options={selectedSubObj.hsnCodes.map((h: any) => ({
                                    value: String(h.code),
                                    label: h.materialType
                                      ? `${h.materialType} (${h.code})`
                                      : String(h.code),
                                  }))}
                                  value={row.hsnCode || null}
                                  placeholder="Select HSN"
                                  onChange={(val) =>
                                    updateRow(row.uid, (r) => ({ ...r, hsnCode: val }))
                                  }
                                />
                              ) : (
                                <Input
                                  placeholder="HSN Code"
                                  value={row.hsnCode}
                                  onChange={(e) =>
                                    updateRow(row.uid, (r) => ({ ...r, hsnCode: e.target.value }))
                                  }
                                  className="h-9 text-xs"
                                />
                              )}
                            </div>

                            <div>
                              <Label className="text-xs font-semibold mb-1">
                                SKU (Blank = Auto-generate)
                              </Label>
                              <Input
                                placeholder="Auto-generated if empty"
                                value={row.sku}
                                onChange={(e) =>
                                  updateRow(row.uid, (r) => ({ ...r, sku: e.target.value }))
                                }
                                className="h-9 text-xs"
                              />
                            </div>
                          </div>

                          {/* Image URL & Sub Images & Is New */}
                          <div className="space-y-2">
                            <div>
                              <Label className="text-xs font-semibold mb-1">
                                Main Image URL (Optional if uploaded)
                              </Label>
                              <Input
                                placeholder="https://..."
                                value={row.main_image_url}
                                onChange={(e) => {
                                  const url = e.target.value;
                                  updateRow(row.uid, (r) => ({
                                    ...r,
                                    main_image_url: url,
                                    main_image_preview: r.main_image_file ? r.main_image_preview : url,
                                  }));
                                }}
                                className="h-9 text-xs"
                              />
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1">
                              <label className="cursor-pointer px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700">
                                + Sub Images ({row.sub_image_previews.length}/4)
                                <input
                                  type="file"
                                  multiple
                                  accept="image/jpeg,image/png,image/webp"
                                  className="hidden"
                                  onChange={(e) => handleRowSubImages(row.uid, e.target.files)}
                                />
                              </label>
                              <Checkbox
                                label="New Product"
                                checked={row.is_new}
                                onChange={(checked) =>
                                  updateRow(row.uid, (r) => ({ ...r, is_new: checked }))
                                }
                              />
                            </div>
                          </div>

                          {/* Monthly Rent Rows */}
                          {isMonthlyRent && (
                            <div className="md:col-span-4 p-3 rounded-xl bg-white dark:bg-gray-800 border border-indigo-200 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-indigo-800 dark:text-indigo-300">
                                  Monthly Rent Pricing
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRow(row.uid, (r) => ({
                                      ...r,
                                      months: [
                                        ...r.months,
                                        { month: "", price: "", cancelPrice: "" },
                                      ],
                                    }))
                                  }
                                  className="px-2.5 py-1 rounded-md bg-indigo-600 text-white text-xs font-semibold"
                                >
                                  + Add Month
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {row.months.map((m, mIdx) => (
                                  <div
                                    key={mIdx}
                                    className="flex items-center gap-1.5 p-2 rounded-lg border border-gray-200 bg-slate-50"
                                  >
                                    <div className="w-32">
                                      <SearchableDropdown
                                        usePortal
                                        searchable={false}
                                        options={monthOptions}
                                        value={m.month || null}
                                        placeholder="Month"
                                        onChange={(val) =>
                                          updateRow(row.uid, (r) => ({
                                            ...r,
                                            months: r.months.map((item, j) =>
                                              j === mIdx ? { ...item, month: val } : item
                                            ),
                                          }))
                                        }
                                      />
                                    </div>
                                    <Input
                                      placeholder="Price"
                                      value={m.price}
                                      onChange={(e) =>
                                        updateRow(row.uid, (r) => ({
                                          ...r,
                                          months: r.months.map((item, j) =>
                                            j === mIdx
                                              ? {
                                                  ...item,
                                                  price: e.target.value.replace(/[^0-9.]/g, ""),
                                                }
                                              : item
                                          ),
                                        }))
                                      }
                                      className="h-9 text-xs"
                                    />
                                    <Input
                                      placeholder="MRP"
                                      value={m.cancelPrice}
                                      onChange={(e) =>
                                        updateRow(row.uid, (r) => ({
                                          ...r,
                                          months: r.months.map((item, j) =>
                                            j === mIdx
                                              ? {
                                                  ...item,
                                                  cancelPrice: e.target.value.replace(
                                                    /[^0-9.]/g,
                                                    ""
                                                  ),
                                                }
                                              : item
                                          ),
                                        }))
                                      }
                                      className="h-9 text-xs"
                                    />
                                    {row.months.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateRow(row.uid, (r) => ({
                                            ...r,
                                            months: r.months.filter((_, j) => j !== mIdx),
                                          }))
                                        }
                                        className="p-1 text-red-500"
                                      >
                                        <FiTrash2 />
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Dynamic Custom Attributes for this Row */}
                          {activeAttrs.length > 0 && (
                            <div className="md:col-span-4 p-3 rounded-xl bg-amber-50/60 dark:bg-gray-800 border border-amber-200 dark:border-gray-700 space-y-3">
                              <span className="text-xs font-bold text-gray-800 dark:text-white block">
                                Custom Attributes (Optional)
                              </span>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {activeAttrs.map((attr, aIdx) => {
                                  const sel = row.custom_attributes.find(
                                    (c) => c.attribute_name.toLowerCase() === attr.name.toLowerCase()
                                  ) || { attribute_name: attr.name, item_type: "", values: [] };

                                  const setRowAttr = (nextItemType: string, nextValues: string[]) => {
                                    updateRow(row.uid, (r) => {
                                      const existsIdx = r.custom_attributes.findIndex(
                                        (c) =>
                                          c.attribute_name.toLowerCase() === attr.name.toLowerCase()
                                      );
                                      const nextList = [...r.custom_attributes];
                                      const entry = {
                                        attribute_name: attr.name,
                                        item_type: nextItemType,
                                        values: nextValues,
                                      };
                                      if (existsIdx >= 0) nextList[existsIdx] = entry;
                                      else nextList.push(entry);
                                      return { ...r, custom_attributes: nextList };
                                    });
                                  };

                                  if (attr.mode === "grouped" && attr.item_types.length > 0) {
                                    const selectedTypeObj = attr.item_types.find(
                                      (it) => it.label === sel.item_type
                                    );
                                    return (
                                      <div key={`${attr.name}-${aIdx}`} className="space-y-2">
                                        <Label className="text-xs font-semibold">
                                          {attr.name} — Item Type
                                        </Label>
                                        <SearchableDropdown
                                          usePortal
                                          searchable
                                          options={attr.item_types.map((it) => ({
                                            value: it.label,
                                            label: it.label,
                                          }))}
                                          value={sel.item_type || null}
                                          placeholder={`Select ${attr.name} type`}
                                          onChange={(val) => setRowAttr(val, [])}
                                        />
                                        {selectedTypeObj && (
                                          <div className="flex flex-wrap gap-1.5 pt-1">
                                            {selectedTypeObj.options.map((opt) => {
                                              const active = sel.values.includes(opt);
                                              return (
                                                <button
                                                  key={opt}
                                                  type="button"
                                                  onClick={() => {
                                                    const nextVals = active
                                                      ? sel.values.filter((v) => v !== opt)
                                                      : [...sel.values, opt];
                                                    setRowAttr(sel.item_type, nextVals);
                                                  }}
                                                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition ${
                                                    active
                                                      ? "bg-blue-600 text-white border-blue-600"
                                                      : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                                                  }`}
                                                >
                                                  {opt}
                                                </button>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  }

                                  return (
                                    <div key={`${attr.name}-${aIdx}`} className="space-y-1.5">
                                      <Label className="text-xs font-semibold">{attr.name}</Label>
                                      <div className="flex flex-wrap gap-1.5">
                                        {attr.options.map((opt) => {
                                          const active = sel.values.includes(opt);
                                          return (
                                            <button
                                              key={opt}
                                              type="button"
                                              onClick={() => {
                                                const nextVals = active
                                                  ? sel.values.filter((v) => v !== opt)
                                                  : [...sel.values, opt];
                                                setRowAttr("", nextVals);
                                              }}
                                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition ${
                                                active
                                                  ? "bg-blue-600 text-white border-blue-600"
                                                  : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                                              }`}
                                            >
                                              {opt}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Dimensions, Deposit & Hashtags */}
                          <div className="md:col-span-4 grid grid-cols-2 sm:grid-cols-6 gap-2 pt-1">
                            {isRent && (
                              <div>
                                <Label className="text-[11px] font-semibold mb-1">Deposit</Label>
                                <Input
                                  placeholder="0"
                                  value={row.deposit_amount}
                                  onChange={(e) =>
                                    updateRow(row.uid, (r) => ({
                                      ...r,
                                      deposit_amount: e.target.value.replace(/[^0-9.]/g, ""),
                                    }))
                                  }
                                  className="h-8 text-xs"
                                />
                              </div>
                            )}
                            <div>
                              <Label className="text-[11px] font-semibold mb-1">Weight (kg)</Label>
                              <Input
                                value={row.weight}
                                onChange={(e) =>
                                  updateRow(row.uid, (r) => ({ ...r, weight: e.target.value }))
                                }
                                className="h-8 text-xs"
                              />
                            </div>
                            <div>
                              <Label className="text-[11px] font-semibold mb-1">Length (cm)</Label>
                              <Input
                                value={row.length}
                                onChange={(e) =>
                                  updateRow(row.uid, (r) => ({ ...r, length: e.target.value }))
                                }
                                className="h-8 text-xs"
                              />
                            </div>
                            <div>
                              <Label className="text-[11px] font-semibold mb-1">Breadth (cm)</Label>
                              <Input
                                value={row.breadth}
                                onChange={(e) =>
                                  updateRow(row.uid, (r) => ({ ...r, breadth: e.target.value }))
                                }
                                className="h-8 text-xs"
                              />
                            </div>
                            <div>
                              <Label className="text-[11px] font-semibold mb-1">Height (cm)</Label>
                              <Input
                                value={row.height}
                                onChange={(e) =>
                                  updateRow(row.uid, (r) => ({ ...r, height: e.target.value }))
                                }
                                className="h-8 text-xs"
                              />
                            </div>
                            <div className={isRent ? "" : "sm:col-span-2"}>
                              <Label className="text-[11px] font-semibold mb-1">Hashtags</Label>
                              <Input
                                placeholder="#tag1, #tag2"
                                value={row.hashtags}
                                onChange={(e) =>
                                  updateRow(row.uid, (r) => ({
                                    ...r,
                                    hashtags: normalizeHashtagInput(e.target.value),
                                  }))
                                }
                                className="h-8 text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Submit Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Total Rows: <span className="font-bold text-gray-800 dark:text-white">{rows.length}</span>{" "}
          | Ready:{" "}
          <span className="font-bold text-emerald-600">
            {rows.filter((r) => getRowErrors(r).length === 0).length}
          </span>
        </p>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push("/product")}
            disabled={isSubmitting}
            className="px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 text-sm font-semibold hover:bg-gray-50 dark:hover:bg-gray-700 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmitAll}
            disabled={isSubmitting || rows.length === 0}
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-md transition flex items-center gap-2 disabled:opacity-60"
          >
            {isSubmitting ? (
              <Loader type="button" text="Uploading Products..." iconClassName="text-white" />
            ) : (
              <span>Upload All Products ({rows.length})</span>
            )}
          </button>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
