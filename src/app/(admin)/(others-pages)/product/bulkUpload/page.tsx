import React, { Suspense } from "react";
import BulkUploadProductPage from "@/pages/product/BulkUploadProductPage";

const page = () => {
  return (
    <div>
      <Suspense fallback={null}>
        <BulkUploadProductPage />
      </Suspense>
    </div>
  );
};

export default page;
